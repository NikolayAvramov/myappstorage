import { NextRequest, NextResponse } from "next/server";
import {
  getProjectAuthContext,
  getRefreshCookieName,
  getClearRefreshCookieOptions,
  revokeSession,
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

    const refreshToken = request.cookies.get(getRefreshCookieName())?.value;

    if (refreshToken) {
      await revokeSession(context.database, refreshToken);
    }

    const response = NextResponse.json({
      success: true,
      message: "Logged out successfully.",
    });

    response.cookies.set(
      getRefreshCookieName(),
      "",
      getClearRefreshCookieOptions(projectId),
    );

    return response;
  } catch (error) {
    console.error("Logout error:", error);

    return NextResponse.json(
      { success: false, message: "Could not log out." },
      { status: 500 },
    );
  }
}
