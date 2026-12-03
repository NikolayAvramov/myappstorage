import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/app/lib/mongodb";

type RouteContext = {
  params: Promise<{
    id: string;
    collection: string;
    documentId: string;
  }>;
};

type CollectionField = {
  name: string;
  type: string;
  required: boolean;
};

const METADATA_COLLECTION = "__unibaza_collections";

const RESERVED_COLLECTIONS = new Set([
  "users",
  "sessions",
  METADATA_COLLECTION,
]);

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

async function getCollection(projectId: string, collectionName: string) {
  if (!ObjectId.isValid(projectId)) {
    throw new Error("INVALID_PROJECT_ID");
  }

  if (
    !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(collectionName) ||
    RESERVED_COLLECTIONS.has(collectionName)
  ) {
    throw new Error("INVALID_COLLECTION");
  }

  const platformDb = await getDatabase();

  const project = await platformDb
    .collection("projects")
    .findOne(
      { _id: new ObjectId(projectId) },
      { projection: { databaseName: 1 } },
    );

  if (!project || typeof project.databaseName !== "string") {
    throw new Error("PROJECT_NOT_FOUND");
  }

  const database = await getDatabase(project.databaseName);

  const metadata = await database
    .collection(METADATA_COLLECTION)
    .findOne({ name: collectionName });

  if (!metadata) {
    throw new Error("COLLECTION_NOT_FOUND");
  }

  return {
    collectionDb: database.collection(collectionName),
    fields: (metadata.fields ?? []) as CollectionField[],
  };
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

function serializeValue(value: unknown): unknown {
  if (value instanceof ObjectId) return value.toString();
  if (value instanceof Date) return value.toISOString();

  if (Array.isArray(value)) {
    return value.map(serializeValue);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, serializeValue(item)]),
    );
  }

  return value;
}

function convertFields(
  input: Record<string, unknown>,
  fields: CollectionField[],
) {
  const document: Record<string, unknown> = {};

  for (const key of Object.keys(input)) {
    if (["_id", "userId", "createdAt", "updatedAt"].includes(key)) {
      return {
        success: false as const,
        error: `The field "${key}" is reserved.`,
      };
    }

    if (!fields.some((field) => field.name === key)) {
      return {
        success: false as const,
        error: `Unknown field: "${key}".`,
      };
    }
  }

  for (const field of fields) {
    if (!(field.name in input)) continue;

    const value = input[field.name];

    if (value === undefined) continue;

    if (value === null || value === "") {
      document[field.name] = value;
      continue;
    }

    switch (field.type) {
      case "String":
        if (typeof value !== "string") {
          return {
            success: false as const,
            error: `${field.name} must be a string.`,
          };
        }
        document[field.name] = value;
        break;

      case "Number": {
        const number = Number(value);

        if (!Number.isFinite(number)) {
          return {
            success: false as const,
            error: `${field.name} must be a valid number.`,
          };
        }

        document[field.name] = number;
        break;
      }

      case "Boolean":
        if (typeof value === "boolean") {
          document[field.name] = value;
        } else if (value === "true" || value === "false") {
          document[field.name] = value === "true";
        } else {
          return {
            success: false as const,
            error: `${field.name} must be true or false.`,
          };
        }
        break;

      case "Date": {
        const date = new Date(value as string);

        if (Number.isNaN(date.getTime())) {
          return {
            success: false as const,
            error: `${field.name} must be a valid date.`,
          };
        }

        document[field.name] = date;
        break;
      }

      case "ObjectId":
        if (typeof value !== "string" || !ObjectId.isValid(value)) {
          return {
            success: false as const,
            error: `${field.name} must be a valid ObjectId.`,
          };
        }

        document[field.name] = new ObjectId(value);
        break;

      case "Array":
        if (!Array.isArray(value)) {
          return {
            success: false as const,
            error: `${field.name} must be an array.`,
          };
        }

        document[field.name] = value;
        break;

      case "Object":
        if (
          value === null ||
          Array.isArray(value) ||
          typeof value !== "object"
        ) {
          return {
            success: false as const,
            error: `${field.name} must be an object.`,
          };
        }

        document[field.name] = value;
        break;

      default:
        return {
          success: false as const,
          error: `Unsupported field type: ${field.type}.`,
        };
    }
  }

  return { success: true as const, document };
}

function handleError(error: unknown) {
  if (error instanceof Error) {
    switch (error.message) {
      case "INVALID_PROJECT_ID":
        return jsonError("Invalid project ID.", 400);
      case "INVALID_COLLECTION":
        return jsonError("Access to this collection is not allowed.", 403);
      case "PROJECT_NOT_FOUND":
        return jsonError("Project not found.", 404);
      case "COLLECTION_NOT_FOUND":
        return jsonError("Collection not found.", 404);
      case "INVALID_DOCUMENT_ID":
        return jsonError("Invalid document ID.", 400);
    }
  }

  console.error("ADMIN DOCUMENT API ERROR:", error);
  return jsonError("An unexpected error occurred.", 500);
}

// PATCH: Редактира документ независимо от неговия userId.
export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id, collection, documentId } = await params;
    const result = await getCollection(id, collection);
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

    const converted = convertFields(
      body as Record<string, unknown>,
      result.fields,
    );

    if (!converted.success) {
      return jsonError(converted.error, 400);
    }

    if (Object.keys(converted.document).length === 0) {
      return jsonError("At least one field is required.", 400);
    }

    const updated = await result.collectionDb.findOneAndUpdate(
      { _id },
      {
        $set: {
          ...converted.document,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" },
    );

    if (!updated) {
      return jsonError("Document not found.", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Document updated successfully.",
      document: serializeValue(updated),
    });
  } catch (error) {
    return handleError(error);
  }
}

// DELETE: Изтрива документ независимо от неговия userId.
export async function DELETE(_: Request, { params }: RouteContext) {
  try {
    const { id, collection, documentId } = await params;
    const result = await getCollection(id, collection);
    const _id = parseDocumentId(documentId);

    const deleted = await result.collectionDb.deleteOne({ _id });

    if (deleted.deletedCount === 0) {
      return jsonError("Document not found.", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    return handleError(error);
  }
}
