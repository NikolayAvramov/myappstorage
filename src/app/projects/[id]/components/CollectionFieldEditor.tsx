"use client";

import { useEffect, useState } from "react";
import type { Collection, CollectionField } from "../types/project";

type FieldType = CollectionField["type"];

type Props = {
  projectId: string;
  collection: Collection;
  onSaved: (collection: Collection) => void;
};

const FIELD_TYPES: FieldType[] = [
  "String",
  "Number",
  "Boolean",
  "Date",
  "ObjectId",
  "Array",
  "Object",
];

export default function CollectionFieldsEditor({
  projectId,
  collection,
  onSaved,
}: Props) {
  const [fields, setFields] = useState<CollectionField[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setFields(collection.fields ?? []);
    setError("");
    setSuccess("");
  }, [collection]);

  function updateField(index: number, updates: Partial<CollectionField>) {
    setFields((current) =>
      current.map((field, i) =>
        i === index ? { ...field, ...updates } : field,
      ),
    );
  }

  function addField() {
    setFields((current) => [
      ...current,
      {
        name: "",
        type: "String",
        required: false,
      },
    ]);
  }

  function removeField(index: number) {
    setFields((current) => current.filter((_, i) => i !== index));
  }

  async function saveFields() {
    setError("");
    setSuccess("");

    if (fields.length === 0) {
      setError("At least one field is required.");
      return;
    }

    const normalizedFields = fields.map((field) => ({
      ...field,
      name: field.name.trim(),
    }));

    const validName = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;

    for (const field of normalizedFields) {
      if (
        !validName.test(field.name) ||
        field.name === "_id" ||
        field.name === "userId"
      ) {
        setError(`Invalid or reserved field name: ${field.name}`);
        return;
      }

      if (!FIELD_TYPES.includes(field.type)) {
        setError(`Invalid field type for "${field.name}".`);
        return;
      }
    }

    const names = normalizedFields.map((field) => field.name);

    if (new Set(names).size !== names.length) {
      setError("Field names must be unique.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(`/api/projects/${projectId}/collections`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: collection.name,
          fields: normalizedFields,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to update collection fields.");
      }

      if (!data.collection) {
        throw new Error("Invalid server response.");
      }

      onSaved(data.collection);
      setFields(normalizedFields);
      setSuccess("Collection fields updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update collection fields.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-b border-slate-800 p-5">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold text-white">Collection fields</h3>
          <p className="mt-1 text-xs text-slate-500">
            Manage the schema for {collection.name}
          </p>
        </div>

        <button
          type="button"
          onClick={addField}
          className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          + Add field
        </button>
      </div>

      <div className="space-y-3">
        {fields.map((field, index) => (
          <div
            key={index}
            className="grid grid-cols-1 gap-3 rounded-lg border border-slate-800 bg-[#0b1120] p-3 md:grid-cols-[1fr_150px_auto_auto]"
          >
            <input
              type="text"
              value={field.name}
              onChange={(event) =>
                updateField(index, {
                  name: event.target.value,
                })
              }
              placeholder="Field name"
              className="min-w-0 rounded-lg border border-slate-700 bg-[#111c31] px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
            />

            <select
              value={field.type}
              onChange={(event) =>
                updateField(index, {
                  type: event.target.value as FieldType,
                })
              }
              className="rounded-lg border border-slate-700 bg-[#111c31] px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
            >
              {FIELD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={field.required}
                onChange={(event) =>
                  updateField(index, {
                    required: event.target.checked,
                  })
                }
                className="accent-blue-500"
              />
              Required
            </label>

            <button
              type="button"
              onClick={() => removeField(index)}
              disabled={fields.length <= 1}
              className="text-sm text-red-400 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-30"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {success && (
        <div className="mt-4 rounded-lg border border-emerald-900 bg-emerald-950/30 p-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={saveFields}
          disabled={saving}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save fields"}
        </button>
      </div>
    </div>
  );
}
