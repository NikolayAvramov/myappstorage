import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, getProjectAuthContext } from "@/app/lib/auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const { id: projectId } = await params;

    const context = await getProjectAuthContext(projectId);

    if (!context) {
      return NextResponse.json(
        { success: false, message: "Project not found." },
        { status: 404 },
      );
    }

    const auth = await authenticateRequest(
      request,
      projectId,
      context.database,
    );

    if (!auth.success) {
      return NextResponse.json(
        {
          success: false,
          message: auth.message,
        },
        { status: auth.status },
      );
    }

    return NextResponse.json({
      success: true,
      user: auth.user,
    });
  } catch (error) {
    console.error("Get current user error:", error);

    return NextResponse.json(
      { success: false, message: "Could not load user." },
      { status: 500 },
    );
  }
}
