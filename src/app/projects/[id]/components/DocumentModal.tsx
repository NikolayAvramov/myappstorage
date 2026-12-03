"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { Collection, DocumentRecord } from "../types/project";

type Props = {
  open: boolean;
  onClose: () => void;
  selectedCollection: Collection | null;
  editingDocument: DocumentRecord | null;
  formValues: Record<string, string>;
  setFormValues: Dispatch<SetStateAction<Record<string, string>>>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  error: string;
  saving: boolean;
};

export default function DocumentModal({
  open,
  onClose,
  selectedCollection,
  editingDocument,
  formValues,
  setFormValues,
  onSubmit,
  error,
  saving,
}: Props) {
  return (
    <>
      {open && selectedCollection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-700 bg-[#111c31] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 p-6">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {editingDocument ? "Edit document" : "Add document"}
                </h2>

                <p className="mt-1 text-sm text-slate-400">
                  Collection: {selectedCollection.name}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="text-xl text-slate-400 hover:text-white"
              >
                ×
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-5 p-6">
              {selectedCollection.fields.map((field) => (
                <div key={field.name}>
                  <label className="mb-2 block text-sm font-medium text-slate-300">
                    {field.name}

                    {field.required && (
                      <span className="ml-1 text-red-400">*</span>
                    )}

                    <span className="ml-2 text-xs text-slate-500">
                      {field.type}
                    </span>
                  </label>

                  {field.type === "Boolean" ? (
                    <select
                      value={formValues[field.name] ?? "false"}
                      onChange={(event) =>
                        setFormValues((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2.5 text-white outline-none focus:border-blue-500"
                    >
                      <option value="true">True</option>
                      <option value="false">False</option>
                    </select>
                  ) : field.type === "Object" || field.type === "Array" ? (
                    <textarea
                      value={formValues[field.name] ?? ""}
                      onChange={(event) =>
                        setFormValues((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                      rows={4}
                      placeholder={
                        field.type === "Array"
                          ? '["item1", "item2"]'
                          : '{"key": "value"}'
                      }
                      required={field.required}
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2.5 font-mono text-sm text-white outline-none focus:border-blue-500"
                    />
                  ) : (
                    <input
                      type={
                        field.type === "Number"
                          ? "number"
                          : field.type === "Date"
                            ? "datetime-local"
                            : "text"
                      }
                      step={field.type === "Number" ? "any" : undefined}
                      value={formValues[field.name] ?? ""}
                      onChange={(event) =>
                        setFormValues((current) => ({
                          ...current,
                          [field.name]: event.target.value,
                        }))
                      }
                      placeholder={`Enter ${field.name}`}
                      required={field.required}
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2.5 text-white outline-none focus:border-blue-500"
                    />
                  )}
                </div>
              ))}

              {error && (
                <div className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingDocument
                      ? "Save changes"
                      : "Create document"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
