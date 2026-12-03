import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/app/lib/mongodb";

type Project = {
  _id: ObjectId;
  name: string;
  slug: string;
  databaseName: string;
  description: string;
  createdAt: Date;
};

function serializeProject(project: Project) {
  return {
    id: project._id.toString(),
    name: project.name,
    slug: project.slug,
    databaseName: project.databaseName,
    description: project.description,
    createdAt: project.createdAt.toISOString(),
  };
}

// GET /api/projects
// Връща всички проекти.
export async function GET() {
  try {
    const db = await getDatabase();
    const projects = await db
      .collection<Project>("projects")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({
      success: true,
      projects: projects.map(serializeProject),
    });
  } catch (error) {
    console.error("GET projects error:", error);

    return NextResponse.json(
      { success: false, message: "Could not load projects." },
      { status: 500 },
    );
  }
}

// POST /api/projects
// Създава проект и отделна MongoDB база за него.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const name = typeof body.name === "string" ? body.name.trim() : "";

    const description =
      typeof body.description === "string" ? body.description.trim() : "";

    if (!name || name.length < 2 || name.length > 60) {
      return NextResponse.json(
        {
          success: false,
          message: "Project name must be between 2 and 60 characters.",
        },
        { status: 400 },
      );
    }

    if (description.length > 300) {
      return NextResponse.json(
        {
          success: false,
          message: "Description cannot exceed 300 characters.",
        },
        { status: 400 },
      );
    }

    const slug = name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    if (!slug) {
      return NextResponse.json(
        {
          success: false,
          message: "Please use a name containing Latin letters or numbers.",
        },
        { status: 400 },
      );
    }

    const platformDb = await getDatabase();

    const projectsCollection = platformDb.collection<Project>("projects");

    await projectsCollection.createIndex({ slug: 1 }, { unique: true });

    const existingProject = await projectsCollection.findOne({ slug });

    if (existingProject) {
      return NextResponse.json(
        {
          success: false,
          message: "A project with this name already exists.",
        },
        { status: 409 },
      );
    }

    const projectId = new ObjectId();
    const databaseName = `project_${projectId.toHexString()}`;
    const createdAt = new Date();

    // Създаваме отделната база чрез запис на първоначален документ.
    const projectDb = await getDatabase(databaseName);

    await projectDb.collection("_metadata").insertOne({
      projectId: projectId.toString(),
      name,
      createdAt,
    });

    const project: Project = {
      _id: projectId,
      name,
      slug,
      databaseName,
      description,
      createdAt,
    };

    await projectsCollection.insertOne(project);

    return NextResponse.json(
      {
        success: true,
        message: "Project created successfully.",
        project: serializeProject(project),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST project error:", error);

    return NextResponse.json(
      { success: false, message: "Could not create project." },
      { status: 500 },
    );
  }
}
