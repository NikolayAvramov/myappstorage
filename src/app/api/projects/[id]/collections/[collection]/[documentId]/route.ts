import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { authenticateRequest, getProjectAuthContext } from "@/app/lib/auth";

type RouteContext = {
  params: Promise<{
    id: string;
    collection: string;
    documentId: string;
  }>;
};

const RESERVED_COLLECTIONS = new Set([
  "users",
  "sessions",
  "__unibaza_collections",
]);

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

function parseDocumentId(id: string) {
  if (
    !ObjectId.isValid(id) ||
    new ObjectId(id).toHexString() !== id.toLowerCase()
  ) {
    throw new Error("INVALID_DOCUMENT_ID");
  }

  return new ObjectId(id);
}

async function getAuthorizedDocumentCollection(
  request: Request,
  projectId: string,
  collectionName: string,
) {
  if (!ObjectId.isValid(projectId)) {
    return { error: jsonError("Invalid project ID.", 400) };
  }

  if (
    !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(collectionName) ||
    RESERVED_COLLECTIONS.has(collectionName)
  ) {
    return {
      error: jsonError("Access to this collection is not allowed.", 403),
    };
  }

  const context = await getProjectAuthContext(projectId);

  if (!context) {
    return { error: jsonError("Project not found.", 404) };
  }

  const auth = await authenticateRequest(request, projectId, context.database);

  if (!auth.success) {
    return { error: jsonError(auth.message, auth.status) };
  }

  const metadata = await context.database
    .collection("__unibaza_collections")
    .findOne({ name: collectionName });

  if (!metadata) {
    return { error: jsonError("Collection not found.", 404) };
  }

  return {
    database: context.database,
    collectionDb: context.database.collection(collectionName),
    userId: auth.userId,
  };
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id, collection, documentId } = await params;

    const access = await getAuthorizedDocumentCollection(
      request,
      id,
      collection,
    );

    if ("error" in access) return access.error;

    const _id = parseDocumentId(documentId);

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON request body.", 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("Request body must be a JSON object.", 400);
    }

    const input = body as Record<string, unknown>;

    const forbiddenFields = ["_id", "userId", "createdAt", "updatedAt"];

    if (forbiddenFields.some((field) => field in input)) {
      return jsonError(
        "You cannot modify document ownership or system fields.",
        400,
      );
    }

    if (Object.keys(input).length === 0) {
      return jsonError("At least one field is required.", 400);
    }

    const result = await access.collectionDb.findOneAndUpdate(
      {
        _id,
        userId: access.userId,
      },
      {
        $set: {
          ...input,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" },
    );

    if (!result) {
      return jsonError("Document not found.", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Document updated successfully.",
      document: {
        ...result,
        _id: result._id.toString(),
        userId: result.userId.toString(),
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_DOCUMENT_ID") {
      return jsonError("Invalid document ID.", 400);
    }

    console.error("PATCH DOCUMENT ERROR:", error);
    return jsonError("Failed to update document.", 500);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const { id, collection, documentId } = await params;

    const access = await getAuthorizedDocumentCollection(
      request,
      id,
      collection,
    );

    if ("error" in access) return access.error;

    const _id = parseDocumentId(documentId);

    const result = await access.collectionDb.deleteOne({
      _id,
      userId: access.userId,
    });

    if (result.deletedCount === 0) {
      return jsonError("Document not found.", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_DOCUMENT_ID") {
      return jsonError("Invalid document ID.", 400);
    }

    console.error("DELETE DOCUMENT ERROR:", error);
    return jsonError("Failed to delete document.", 500);
  }
}
