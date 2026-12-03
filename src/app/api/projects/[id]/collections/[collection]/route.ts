import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { authenticateRequest, getProjectAuthContext } from "@/app/lib/auth";

type FieldType =
  | "String"
  | "Number"
  | "Boolean"
  | "Date"
  | "ObjectId"
  | "Array"
  | "Object";

type CollectionField = {
  name: string;
  type: FieldType;
  required: boolean;
};

type RouteContext = {
  params: Promise<{
    id: string;
    collection: string;
  }>;
};

const METADATA_COLLECTION = "__unibaza_collections";

const RESERVED_COLLECTIONS = new Set([
  "users",
  "sessions",
  METADATA_COLLECTION,
]);

const ALLOWED_FIELD_TYPES: FieldType[] = [
  "String",
  "Number",
  "Boolean",
  "Date",
  "ObjectId",
  "Array",
  "Object",
];

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

function validateFields(
  fields: unknown,
):
  | { success: true; fields: CollectionField[] }
  | { success: false; error: string } {
  if (!Array.isArray(fields) || fields.length === 0) {
    return { success: false, error: "At least one field is required." };
  }

  const normalizedFields: CollectionField[] = [];

  for (const field of fields) {
    if (!field || typeof field !== "object" || Array.isArray(field)) {
      return { success: false, error: "Invalid field definition." };
    }

    const candidate = field as Record<string, unknown>;

    if (
      typeof candidate.name !== "string" ||
      !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(candidate.name) ||
      candidate.name === "_id" ||
      candidate.name === "userId"
    ) {
      return {
        success: false,
        error: `Invalid or reserved field name: ${candidate.name ?? ""}`,
      };
    }

    if (
      typeof candidate.type !== "string" ||
      !ALLOWED_FIELD_TYPES.includes(candidate.type as FieldType)
    ) {
      return {
        success: false,
        error: `Invalid field type: ${candidate.type ?? ""}`,
      };
    }

    normalizedFields.push({
      name: candidate.name,
      type: candidate.type as FieldType,
      required: candidate.required === true,
    });
  }

  const names = normalizedFields.map((field) => field.name);

  if (new Set(names).size !== names.length) {
    return { success: false, error: "Field names must be unique." };
  }

  return { success: true, fields: normalizedFields };
}

function getBsonType(type: FieldType): string | string[] {
  const types: Record<FieldType, string | string[]> = {
    String: "string",
    Number: ["int", "long", "double", "decimal"],
    Boolean: "bool",
    Date: "date",
    ObjectId: "objectId",
    Array: "array",
    Object: "object",
  };

  return types[type];
}

function buildJsonSchema(fields: CollectionField[]) {
  const properties: Record<string, object> = {
    userId: { bsonType: "objectId" },
  };

  for (const field of fields) {
    properties[field.name] = {
      bsonType: getBsonType(field.type),
      description: field.name,
    };
  }

  const requiredFields = [
    "userId",
    ...fields.filter((field) => field.required).map((field) => field.name),
  ];

  return {
    $jsonSchema: {
      bsonType: "object",
      properties,
      required: requiredFields,
      additionalProperties: true,
    },
  };
}

async function getAuthorizedCollection(
  request: Request,
  projectId: string,
  collectionName: string,
) {
  if (!ObjectId.isValid(projectId)) {
    return {
      error: jsonError("Invalid project ID.", 400),
    };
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
    return {
      error: jsonError("Project not found.", 404),
    };
  }

  const auth = await authenticateRequest(request, projectId, context.database);

  if (!auth.success) {
    return {
      error: jsonError(auth.message, auth.status),
    };
  }

  const metadata = await context.database
    .collection(METADATA_COLLECTION)
    .findOne({ name: collectionName });

  if (!metadata) {
    return {
      error: jsonError("Collection not found.", 404),
    };
  }

  return {
    database: context.database,
    collectionDb: context.database.collection(collectionName),
    metadata,
    userId: auth.userId,
  };
}

// GET: Return only the current user's documents
export async function GET(request: Request, { params }: RouteContext) {
  try {
    const { id, collection } = await params;

    const result = await getAuthorizedCollection(request, id, collection);

    if ("error" in result) return result.error;

    const url = new URL(request.url);

    const limit = Math.min(
      Math.max(Number(url.searchParams.get("limit")) || 50, 1),
      100,
    );

    const skip = Math.max(Number(url.searchParams.get("skip")) || 0, 0);

    const filter = { userId: result.userId };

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
      documents: documents.map((document) => ({
        ...document,
        _id: document._id.toString(),
        userId: document.userId.toString(),
      })),
      pagination: {
        total,
        limit,
        skip,
      },
    });
  } catch (error) {
    console.error("GET COLLECTION ERROR:", error);
    return jsonError("Failed to fetch collection.", 500);
  }
}

// POST: Create a document owned by the authenticated user
export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { id, collection } = await params;

    const result = await getAuthorizedCollection(request, id, collection);

    if ("error" in result) return result.error;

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

    if ("_id" in input) {
      return jsonError("_id is generated automatically.", 400);
    }

    // Never trust ownership or timestamps sent by the browser.
    const document: Record<string, unknown> = { ...input };
    delete document.userId;
    delete document.createdAt;
    delete document.updatedAt;

    const fields: CollectionField[] = result.metadata.fields ?? [];

    for (const field of fields) {
      if (!(field.name in document)) continue;

      const value = document[field.name];

      if (value === null || value === undefined) continue;

      switch (field.type) {
        case "Date": {
          const date = new Date(value as string);

          if (Number.isNaN(date.getTime())) {
            return jsonError(`Invalid date value for "${field.name}".`, 400);
          }

          document[field.name] = date;
          break;
        }

        case "Number": {
          const number = Number(value);

          if (!Number.isFinite(number)) {
            return jsonError(`Invalid number value for "${field.name}".`, 400);
          }

          document[field.name] = number;
          break;
        }

        case "Boolean": {
          if (typeof value === "string") {
            if (value !== "true" && value !== "false") {
              return jsonError(
                `Invalid boolean value for "${field.name}".`,
                400,
              );
            }

            document[field.name] = value === "true";
          } else if (typeof value !== "boolean") {
            return jsonError(`Invalid boolean value for "${field.name}".`, 400);
          }

          break;
        }

        case "ObjectId": {
          if (typeof value === "string" && ObjectId.isValid(value)) {
            document[field.name] = new ObjectId(value);
          } else {
            return jsonError(
              `Invalid ObjectId value for "${field.name}".`,
              400,
            );
          }

          break;
        }
      }
    }

    const now = new Date();

    document.userId = result.userId;
    document.createdAt = now;
    document.updatedAt = now;

    const insertResult = await result.collectionDb.insertOne(document);

    return NextResponse.json(
      {
        success: true,
        message: "Document created successfully.",
        document: {
          ...document,
          _id: insertResult.insertedId.toString(),
          userId: result.userId.toString(),
        },
      },
      { status: 201 },
    );
  } catch (error: any) {
    console.error("POST COLLECTION ERROR:", error);

    if (
      error?.code === 121 ||
      error?.codeName === "DocumentValidationFailure"
    ) {
      return jsonError("Document validation failed.", 400);
    }

    return jsonError("Failed to create document.", 500);
  }
}

// PATCH: Schema modification is not available through the user API
export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id, collection } = await params;

    const result = await getAuthorizedCollection(request, id, collection);

    if ("error" in result) return result.error;

    return jsonError(
      "Collection schema modification is not allowed through this API.",
      403,
    );
  } catch (error) {
    console.error("PATCH COLLECTION ERROR:", error);
    return jsonError("Failed to process request.", 500);
  }
}
