import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/app/lib/mongodb";

type RouteContext = {
  params: Promise<{
    id: string;
    collection: string;
  }>;
};

type CollectionField = {
  name: string;
  type: string;
  required: boolean;
};

const METADATA_COLLECTION = "__unibaza_collections";

// Системен собственик за записи, създадени от административния панел.
// Не е реален потребител и не дава достъп до чужди потребителски записи.
const ADMIN_USER_ID = new ObjectId("000000000000000000000000");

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
  requireRequired: boolean,
):
  | { success: true; document: Record<string, unknown> }
  | { success: false; error: string } {
  const document: Record<string, unknown> = {};

  for (const key of Object.keys(input)) {
    if (["_id", "userId", "createdAt", "updatedAt"].includes(key)) {
      return {
        success: false,
        error: `The field "${key}" is reserved.`,
      };
    }

    if (!fields.some((field) => field.name === key)) {
      return {
        success: false,
        error: `Unknown field: "${key}".`,
      };
    }
  }

  for (const field of fields) {
    const value = input[field.name];

    if (value === undefined || value === null || value === "") {
      if (requireRequired && field.required) {
        return {
          success: false,
          error: `${field.name} is required.`,
        };
      }

      if (value === null && input[field.name] === null) {
        document[field.name] = null;
      }

      continue;
    }

    try {
      switch (field.type) {
        case "String":
          if (typeof value !== "string") {
            return {
              success: false,
              error: `${field.name} must be a string.`,
            };
          }
          document[field.name] = value;
          break;

        case "Number": {
          const number = Number(value);

          if (!Number.isFinite(number)) {
            return {
              success: false,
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
              success: false,
              error: `${field.name} must be true or false.`,
            };
          }
          break;

        case "Date": {
          const date = new Date(value as string);

          if (Number.isNaN(date.getTime())) {
            return {
              success: false,
              error: `${field.name} must be a valid date.`,
            };
          }

          document[field.name] = date;
          break;
        }

        case "ObjectId":
          if (typeof value !== "string" || !ObjectId.isValid(value)) {
            return {
              success: false,
              error: `${field.name} must be a valid ObjectId.`,
            };
          }

          document[field.name] = new ObjectId(value);
          break;

        case "Array":
          if (!Array.isArray(value)) {
            return {
              success: false,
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
              success: false,
              error: `${field.name} must be an object.`,
            };
          }

          document[field.name] = value;
          break;

        default:
          return {
            success: false,
            error: `Unsupported field type: ${field.type}.`,
          };
      }
    } catch {
      return {
        success: false,
        error: `Invalid value for "${field.name}".`,
      };
    }
  }

  return { success: true, document };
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
    }
  }

  console.error("ADMIN COLLECTION API ERROR:", error);
  return jsonError("An unexpected error occurred.", 500);
}

// GET: Връща всички документи, без филтър по userId.
export async function GET(request: Request, { params }: RouteContext) {
  try {
    const { id, collection } = await params;
    const result = await getCollection(id, collection);

    const url = new URL(request.url);
    const limit = Math.min(
      Math.max(Number(url.searchParams.get("limit")) || 50, 1),
      100,
    );
    const skip = Math.max(Number(url.searchParams.get("skip")) || 0, 0);

    const filter = {};

    const [documents, total] = await Promise.all([
      result.collectionDb
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      result.collectionDb.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      documents: documents.map((document) => serializeValue(document)),
      pagination: { total, limit, skip },
    });
  } catch (error) {
    return handleError(error);
  }
}

// POST: Създава документ от административния панел.
export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { id, collection } = await params;
    const result = await getCollection(id, collection);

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
      true,
    );

    if (!converted.success) {
      return jsonError(converted.error, 400);
    }

    const now = new Date();

    const document = {
      ...converted.document,
      userId: ADMIN_USER_ID,
      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await result.collectionDb.insertOne(document);

    return NextResponse.json(
      {
        success: true,
        message: "Document created successfully.",
        document: serializeValue({
          ...document,
          _id: insertResult.insertedId,
        }),
      },
      { status: 201 },
    );
  } catch (error: any) {
    if (
      error?.code === 121 ||
      error?.codeName === "DocumentValidationFailure"
    ) {
      return jsonError("Document validation failed.", 400);
    }

    return handleError(error);
  }
}
