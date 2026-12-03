import { NextRequest, NextResponse } from "next/server";
import {
  createAuthSession,
  ensureAuthIndexes,
  getProjectAuthContext,
  getRefreshCookieName,
  getRefreshCookieOptions,
  hashPassword,
  type AuthUser,
} from "@/app/lib/auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const { id: projectId } = await params;
    const context = await getProjectAuthContext(projectId);

    if (!context) {
      return NextResponse.json(
        { success: false, message: "Project not found." },
        { status: 404 },
      );
    }

    const body = await request.json();

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        {
          success: false,
          message: "Name must be between 2 and 80 characters.",
        },
        { status: 400 },
      );
    }

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, message: "Please provide a valid email address." },
        { status: 400 },
      );
    }

    if (password.length < 10 || password.length > 128) {
      return NextResponse.json(
        {
          success: false,
          message: "Password must be between 10 and 128 characters.",
        },
        { status: 400 },
      );
    }

    await ensureAuthIndexes(context.database);

    const users = context.database.collection<AuthUser>("users");

    const existingUser = await users.findOne({ email });

    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          message: "An account with this email already exists.",
        },
        { status: 409 },
      );
    }

    const now = new Date();

    const user: AuthUser = {
      _id: new (await import("mongodb")).ObjectId(),
      name,
      email,
      passwordHash: await hashPassword(password),
      role: "user",
      isActive: true,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    };

    await users.insertOne(user);

    const auth = await createAuthSession({
      database: context.database,
      user,
      projectId,
    });

    const response = NextResponse.json(
      {
        success: true,
        message: "Account created successfully.",
        accessToken: auth.accessToken,
        tokenType: "Bearer",
        expiresIn: auth.expiresIn,
        user: auth.user,
      },
      { status: 201 },
    );

    response.cookies.set(
      getRefreshCookieName(),
      auth.refreshToken,
      getRefreshCookieOptions(projectId),
    );

    return response;
  } catch (error: unknown) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "An account with this email already exists.",
        },
        { status: 409 },
      );
    }

    console.error("Register error:", error);

    return NextResponse.json(
      { success: false, message: "Could not create account." },
      { status: 500 },
    );
  }
}
