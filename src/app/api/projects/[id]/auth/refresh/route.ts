import { NextRequest, NextResponse } from "next/server";
import {
  getProjectAuthContext,
  getRefreshCookieName,
  getRefreshCookieOptions,
  getClearRefreshCookieOptions,
  refreshAuthSession,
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

    if (!refreshToken) {
      return NextResponse.json(
        { success: false, message: "Refresh token is missing." },
        { status: 401 },
      );
    }

    const auth = await refreshAuthSession({
      database: context.database,
      projectId,
      refreshToken,
    });

    if (!auth) {
      const response = NextResponse.json(
        {
          success: false,
          message: "Session expired. Please log in again.",
        },
        { status: 401 },
      );

      response.cookies.set(
        getRefreshCookieName(),
        "",
        getClearRefreshCookieOptions(projectId),
      );

      return response;
    }

    const response = NextResponse.json({
      success: true,
      message: "Token refreshed successfully.",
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
    console.error("Refresh token error:", error);

    return NextResponse.json(
      { success: false, message: "Could not refresh token." },
      { status: 500 },
    );
  }
}
