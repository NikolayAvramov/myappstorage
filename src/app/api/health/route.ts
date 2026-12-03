import { NextResponse } from "next/server";
import { getDatabase } from "@/app/lib/mongodb";

export async function GET() {
  try {
    const db = await getDatabase();

    await db.command({ ping: 1 });

    return NextResponse.json({
      status: "success",
      message: "MongoDB connected successfully",
      database: db.databaseName,
    });
  } catch (error) {
    console.error("MongoDB connection error:", error);

    return NextResponse.json(
      {
        status: "error",
        message: "MongoDB connection failed",
      },
      { status: 500 },
    );
  }
}
