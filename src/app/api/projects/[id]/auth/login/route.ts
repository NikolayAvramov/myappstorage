import { NextRequest, NextResponse } from "next/server";
import {
  createAuthSession,
  ensureAuthIndexes,
  getProjectAuthContext,
  getRefreshCookieName,
  getRefreshCookieOptions,
  verifyPassword,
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

    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: "Email and password are required." },
        { status: 400 },
      );
    }

    await ensureAuthIndexes(context.database);

    const users = context.database.collection<AuthUser>("users");

    const user = await users.findOne({
      email,
      isActive: true,
    });

    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password." },
        { status: 401 },
      );
    }

    const auth = await createAuthSession({
      database: context.database,
      user,
      projectId,
    });

    const response = NextResponse.json({
      success: true,
      message: "Login successful.",
      accessToken: auth.accessToken,
      tokenType: "Bearer",
      expiresIn: auth.expiresIn,
      user: auth.user,
    });

    response.cookies.set(
      getRefreshCookieName(),
      auth.refreshToken,
      getRefreshCookieOptions(projectId),
    );

    return response;
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      { success: false, message: "Could not log in." },
      { status: 500 },
    );
  }
}
