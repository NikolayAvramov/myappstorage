import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/app/lib/mongodb";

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
  params: Promise<{ id: string }>;
};

const METADATA_COLLECTION = "__unibaza_collections";

const allowedTypes: FieldType[] = [
  "String",
  "Number",
  "Boolean",
  "Date",
  "ObjectId",
  "Array",
  "Object",
];

function getBsonType(type: FieldType) {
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

function validateFields(
  fields: unknown,
):
  | { success: true; fields: CollectionField[] }
  | { success: false; error: string } {
  if (!Array.isArray(fields) || fields.length === 0) {
    return {
      success: false,
      error: "At least one field is required.",
    };
  }

  const normalizedFields: CollectionField[] = [];

  for (const field of fields) {
    if (
      !field ||
      typeof field.name !== "string" ||
      !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(field.name) ||
      field.name === "_id"
    ) {
      return {
        success: false,
        error: `Invalid field name: ${field?.name ?? ""}`,
      };
    }

    if (!allowedTypes.includes(field.type)) {
      return {
        success: false,
        error: `Invalid field type: ${field.type}`,
      };
    }

    normalizedFields.push({
      name: field.name,
      type: field.type,
      required: field.required === true,
    });
  }

  const fieldNames = normalizedFields.map((field) => field.name);

  if (new Set(fieldNames).size !== fieldNames.length) {
    return {
      success: false,
      error: "Field names must be unique.",
    };
  }

  return {
    success: true,
    fields: normalizedFields,
  };
}

function buildJsonSchema(fields: CollectionField[]) {
  const properties: Record<string, object> = {};

  for (const field of fields) {
    properties[field.name] = {
      bsonType: getBsonType(field.type),
      description: field.name,
    };
  }

  const requiredFields = fields
    .filter((field) => field.required)
    .map((field) => field.name);

  const jsonSchema: Record<string, unknown> = {
    bsonType: "object",
    properties,
    additionalProperties: true,
  };

  if (requiredFields.length > 0) {
    jsonSchema.required = requiredFields;
  }

  return {
    $jsonSchema: jsonSchema,
  };
}

async function getProjectDatabase(id: string) {
  if (!ObjectId.isValid(id)) {
    throw new Error("INVALID_PROJECT_ID");
  }

  const platformDb = await getDatabase();

  const project = await platformDb.collection("projects").findOne({
    _id: new ObjectId(id),
  });

  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }

  return getDatabase(project.databaseName);
}

function handleProjectError(error: unknown) {
  const message = error instanceof Error ? error.message : "";

  if (message === "INVALID_PROJECT_ID") {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }

  if (message === "PROJECT_NOT_FOUND") {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  console.error("Collections API error:", error);

  return NextResponse.json(
    { error: "An unexpected error occurred." },
    { status: 500 },
  );
}

// GET: List project collections
export async function GET(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const db = await getProjectDatabase(id);

    const collections = await db
      .collection(METADATA_COLLECTION)
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({
      success: true,
      collections: collections.map((collection) => ({
        ...collection,
        _id: collection._id.toString(),
      })),
    });
  } catch (error) {
    return handleProjectError(error);
  }
}

// POST: Create a collection
export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();

    const name = typeof body.name === "string" ? body.name.trim() : "";

    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(name)) {
      return NextResponse.json(
        {
          error:
            "Collection name must start with a letter and contain only letters, numbers and underscores.",
        },
        { status: 400 },
      );
    }

    const validation = validateFields(body.fields);

    if (!validation.success) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const fields = validation.fields;
    const db = await getProjectDatabase(id);

    const existingCollection = await db.listCollections({ name }).hasNext();

    if (existingCollection) {
      return NextResponse.json(
        { error: "A collection with this name already exists." },
        { status: 409 },
      );
    }

    await db.createCollection(name, {
      validator: buildJsonSchema(fields),
      validationLevel: "strict",
      validationAction: "error",
    });

    const collectionData = {
      name,
      fields,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await db
      .collection(METADATA_COLLECTION)
      .insertOne(collectionData);

    return NextResponse.json(
      {
        success: true,
        message: "Collection created successfully.",
        collection: {
          _id: result.insertedId.toString(),
          ...collectionData,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleProjectError(error);
  }
}

// PATCH: Update collection fields
export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json();

    const name = typeof body.name === "string" ? body.name.trim() : "";

    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(name)) {
      return NextResponse.json(
        { error: "Invalid collection name." },
        { status: 400 },
      );
    }

    const validation = validateFields(body.fields);

    if (!validation.success) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    console.log("test");
    const fields = validation.fields;
    const db = await getProjectDatabase(id);

    const metadataCollection = db.collection(METADATA_COLLECTION);

    const existingMetadata = await metadataCollection.findOne({ name });

    if (!existingMetadata) {
      return NextResponse.json(
        { error: "Collection not found." },
        { status: 404 },
      );
    }

    const collectionExists = await db.listCollections({ name }).hasNext();

    if (!collectionExists) {
      return NextResponse.json(
        { error: "MongoDB collection does not exist." },
        { status: 404 },
      );
    }

    // Update MongoDB collection validator
    await db.command({
      collMod: name,
      validator: buildJsonSchema(fields),
      validationLevel: "strict",
      validationAction: "error",
    });

    // Update collection metadata
    await metadataCollection.updateOne(
      { _id: existingMetadata._id },
      {
        $set: {
          fields,
          updatedAt: new Date(),
        },
      },
    );

    return NextResponse.json({
      success: true,
      message: "Collection fields updated successfully.",
      collection: {
        ...existingMetadata,
        fields,
        updatedAt: new Date(),
        _id: existingMetadata._id.toString(),
      },
    });
  } catch (error) {
    return handleProjectError(error);
  }
}
