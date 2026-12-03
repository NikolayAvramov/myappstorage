import { createHash, randomBytes } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { SignJWT, jwtVerify } from "jose";
import argon2 from "argon2";
import { getDatabase } from "@/app/lib/mongodb";

const ACCESS_TOKEN_TTL = "15m";
const SESSION_INACTIVITY_MS = 30 * 60 * 1000;
const REFRESH_TOKEN_BYTES = 64;

const JWT_ISSUER = "unibaza";

function getJwtSecret() {
  const secret = process.env.AUTH_JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("AUTH_JWT_SECRET must contain at least 32 characters.");
  }

  return new TextEncoder().encode(secret);
}

export type AuthUser = {
  _id: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: string;
  isActive: boolean;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthSession = {
  _id: ObjectId;
  userId: ObjectId;
  refreshTokenHash: string;
  lastActivityAt: Date;
  expiresAt: Date;
  createdAt: Date;
  revokedAt: Date | null;
};

export type ProjectAuthContext = {
  projectId: string;
  database: Db;
};

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
};

export function serializeUser(user: AuthUser): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
  };
}

export async function getProjectAuthContext(
  projectId: string,
): Promise<ProjectAuthContext | null> {
  if (!ObjectId.isValid(projectId)) {
    return null;
  }

  const platformDb = await getDatabase();

  const project = await platformDb
    .collection("projects")
    .findOne(
      { _id: new ObjectId(projectId) },
      { projection: { databaseName: 1 } },
    );

  if (!project || typeof project.databaseName !== "string") {
    return null;
  }

  const database = await getDatabase(project.databaseName);

  return {
    projectId,
    database,
  };
}

export async function ensureAuthIndexes(database: Db) {
  await Promise.all([
    database
      .collection<AuthUser>("users")
      .createIndex({ email: 1 }, { unique: true, name: "unique_user_email" }),
    database
      .collection<AuthSession>("sessions")
      .createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "session_expiration_ttl" },
      ),
    database
      .collection<AuthSession>("sessions")
      .createIndex({ userId: 1 }, { name: "sessions_by_user" }),
  ]);
}

export async function hashPassword(password: string) {
  return argon2.hash(password, {
    type: argon2.argon2id,
  });
}

export async function verifyPassword(passwordHash: string, password: string) {
  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    return false;
  }
}

function hashRefreshToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function getRefreshCookieName() {
  return "ub_refresh";
}

export function getRefreshCookiePath(projectId: string) {
  return `/api/projects/${projectId}/auth`;
}

export function getRefreshCookieOptions(projectId: string) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: getRefreshCookiePath(projectId),
    maxAge: 30 * 60,
  };
}

export function getClearRefreshCookieOptions(projectId: string) {
  return {
    ...getRefreshCookieOptions(projectId),
    maxAge: 0,
  };
}

async function createAccessToken(args: {
  userId: string;
  projectId: string;
  sessionId: string;
}) {
  return new SignJWT({
    projectId: args.projectId,
    sessionId: args.sessionId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(args.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(`project:${args.projectId}`)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(getJwtSecret());
}

export async function createAuthSession(args: {
  database: Db;
  user: AuthUser;
  projectId: string;
}) {
  const now = new Date();
  const refreshToken = randomBytes(REFRESH_TOKEN_BYTES).toString("hex");

  const session: Omit<AuthSession, "_id"> = {
    userId: args.user._id,
    refreshTokenHash: hashRefreshToken(refreshToken),
    lastActivityAt: now,
    expiresAt: new Date(now.getTime() + SESSION_INACTIVITY_MS),
    createdAt: now,
    revokedAt: null,
  };

  const result = await args.database
    .collection<AuthSession>("sessions")
    .insertOne(session as AuthSession);

  const sessionId = result.insertedId.toString();

  const accessToken = await createAccessToken({
    userId: args.user._id.toString(),
    projectId: args.projectId,
    sessionId,
  });

  return {
    accessToken,
    refreshToken,
    expiresIn: 15 * 60,
    user: serializeUser(args.user),
  };
}

export async function verifyAccessToken(token: string, projectId: string) {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      issuer: JWT_ISSUER,
      audience: `project:${projectId}`,
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.sessionId !== "string" ||
      payload.projectId !== projectId
    ) {
      return null;
    }

    if (
      !ObjectId.isValid(payload.sub) ||
      !ObjectId.isValid(payload.sessionId)
    ) {
      return null;
    }

    return {
      userId: new ObjectId(payload.sub),
      sessionId: new ObjectId(payload.sessionId),
    };
  } catch {
    return null;
  }
}

export async function authenticateRequest(
  request: Request,
  projectId: string,
  database: Db,
) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return {
      success: false as const,
      status: 401,
      message: "Bearer token is required.",
    };
  }

  const token = authorization.slice("Bearer ".length).trim();

  if (!token) {
    return {
      success: false as const,
      status: 401,
      message: "Bearer token is required.",
    };
  }

  const decoded = await verifyAccessToken(token, projectId);

  if (!decoded) {
    return {
      success: false as const,
      status: 401,
      message: "Invalid or expired access token.",
    };
  }

  const sessions = database.collection<AuthSession>("sessions");
  const users = database.collection<AuthUser>("users");
  const now = new Date();

  const session = await sessions.findOne({
    _id: decoded.sessionId,
    userId: decoded.userId,
    revokedAt: null,
    expiresAt: { $gt: now },
  });

  if (!session) {
    return {
      success: false as const,
      status: 401,
      message: "Session expired. Please log in again.",
    };
  }

  const user = await users.findOne({
    _id: decoded.userId,
    isActive: true,
  });

  if (!user) {
    return {
      success: false as const,
      status: 401,
      message: "User account is inactive or does not exist.",
    };
  }

  await sessions.updateOne(
    {
      _id: session._id,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        lastActivityAt: now,
        expiresAt: new Date(now.getTime() + SESSION_INACTIVITY_MS),
      },
    },
  );

  return {
    success: true as const,
    user: serializeUser(user),
    userId: user._id,
    sessionId: session._id,
  };
}

export async function refreshAuthSession(args: {
  database: Db;
  projectId: string;
  refreshToken: string;
}) {
  const sessions = args.database.collection<AuthSession>("sessions");
  const users = args.database.collection<AuthUser>("users");
  const now = new Date();

  const session = await sessions.findOne({
    refreshTokenHash: hashRefreshToken(args.refreshToken),
    revokedAt: null,
    expiresAt: { $gt: now },
  });

  if (!session) {
    return null;
  }

  const user = await users.findOne({
    _id: session.userId,
    isActive: true,
  });

  if (!user) {
    return null;
  }

  const newRefreshToken = randomBytes(REFRESH_TOKEN_BYTES).toString("hex");
  const newExpiresAt = new Date(now.getTime() + SESSION_INACTIVITY_MS);

  const updateResult = await sessions.updateOne(
    {
      _id: session._id,
      refreshTokenHash: hashRefreshToken(args.refreshToken),
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        refreshTokenHash: hashRefreshToken(newRefreshToken),
        lastActivityAt: now,
        expiresAt: newExpiresAt,
      },
    },
  );

  if (updateResult.modifiedCount !== 1) {
    return null;
  }

  const accessToken = await createAccessToken({
    userId: user._id.toString(),
    projectId: args.projectId,
    sessionId: session._id.toString(),
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    expiresIn: 15 * 60,
    user: serializeUser(user),
  };
}

export async function revokeSession(database: Db, refreshToken: string) {
  return database.collection<AuthSession>("sessions").updateOne(
    {
      refreshTokenHash: hashRefreshToken(refreshToken),
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    },
  );
}

export async function revokeUserSession(
  database: Db,
  sessionId: ObjectId,
  userId: ObjectId,
) {
  return database.collection<AuthSession>("sessions").updateOne(
    {
      _id: sessionId,
      userId,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    },
  );
}
