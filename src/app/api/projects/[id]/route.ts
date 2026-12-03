import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/app/lib/mongodb";

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

function createSlug(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function getProject(id: string) {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  const platformDb = await getDatabase();

  const project = await platformDb.collection<Project>("projects").findOne({
    _id: new ObjectId(id),
  });

  if (!project) {
    return null;
  }

  return { platformDb, project };
}

// GET /api/projects/[id]
// Връща конкретен проект.

export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;

    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid project ID." },
        { status: 400 },
      );
    }

    const result = await getProject(id);

    if (!result) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }

    const project = result.project;

    // Връщаме данните директно, както ги очаква ProjectClient.
    return NextResponse.json({
      _id: project._id.toString(),
      name: project.name,
      slug: project.slug,
      databaseName: project.databaseName,
      description: project.description,
      createdAt: project.createdAt.toISOString(),
    });
  } catch (error) {
    console.error("GET project error:", error);

    return NextResponse.json(
      { error: "Could not load project." },
      { status: 500 },
    );
  }
}

// PATCH /api/projects/[id]
// Update project name and description.
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;

    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid project ID." },
        { status: 400 },
      );
    }

    const body = await request.json();

    const result = await getProject(id);

    if (!result) {
      return NextResponse.json(
        { success: false, message: "Project not found." },
        { status: 404 },
      );
    }

    const { platformDb, project } = result;

    const name =
      typeof body.name === "string" ? body.name.trim() : project.name;

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : project.description;

    if (name.length < 2 || name.length > 60) {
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

    const slug = createSlug(name);

    if (!slug) {
      return NextResponse.json(
        {
          success: false,
          message: "Please use a name containing Latin letters or numbers.",
        },
        { status: 400 },
      );
    }

    const projectsCollection = platformDb.collection<Project>("projects");

    const existingProject = await projectsCollection.findOne({
      slug,
      _id: { $ne: project._id },
    });

    if (existingProject) {
      return NextResponse.json(
        {
          success: false,
          message: "A project with this name already exists.",
        },
        { status: 409 },
      );
    }

    const updatedProject = {
      ...project,
      name,
      slug,
      description,
    };

    await projectsCollection.updateOne(
      { _id: project._id },
      {
        $set: {
          name,
          slug,
          description,
        },
      },
    );

    const projectDb = await getDatabase(project.databaseName);

    await projectDb.collection("_metadata").updateOne(
      { projectId: project._id.toString() },
      {
        $set: {
          name,
          updatedAt: new Date(),
        },
      },
    );

    return NextResponse.json({
      success: true,
      message: "Project updated successfully.",
      project: serializeProject(updatedProject),
    });
  } catch (error) {
    console.error("PATCH project error:", error);

    return NextResponse.json(
      { success: false, message: "Could not update project." },
      { status: 500 },
    );
  }
}

// DELETE /api/projects/[id]
// Delete project and its dedicated MongoDB database.
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;

    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid project ID." },
        { status: 400 },
      );
    }

    const body = await request.json();

    const result = await getProject(id);

    if (!result) {
      return NextResponse.json(
        { success: false, message: "Project not found." },
        { status: 404 },
      );
    }

    const { platformDb, project } = result;

    if (body.confirmName !== project.name) {
      return NextResponse.json(
        {
          success: false,
          message: "Project name confirmation does not match.",
        },
        { status: 400 },
      );
    }

    const projectDb = await getDatabase(project.databaseName);
    await projectDb.dropDatabase();

    await platformDb.collection<Project>("projects").deleteOne({
      _id: project._id,
    });

    return NextResponse.json({
      success: true,
      message: "Project and its database deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE project error:", error);

    return NextResponse.json(
      { success: false, message: "Could not delete project." },
      { status: 500 },
    );
  }
}
