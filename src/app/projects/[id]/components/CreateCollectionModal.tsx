"use client";
import type { FormEvent } from "react";
import type { CollectionField } from "../types/project";
type Props = { open: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; name: string; setName: (value: string) => void; fields: CollectionField[]; updateField: (index: number, updates: Partial<CollectionField>) => void; addField: () => void; removeField: (index: number) => void; error: string; saving: boolean };
export default function CreateCollectionModal({ open, onClose, onSubmit, name, setName, fields, updateField, addField, removeField, error, saving }: Props) {
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-700 bg-[#111c31] shadow-2xl">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">Create collection</h2>
                <p className="text-sm text-slate-400 mt-1">Define the collection name and its fields.</p>
              </div>
              <button type="button" onClick={() => onClose()} className="text-slate-400 hover:text-white text-xl">×</button>
            </div>

            <form onSubmit={onSubmit} className="p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Collection name</label>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. categories"
                  required
                  className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2.5 text-white outline-none focus:border-blue-500"
                />
                <p className="text-xs text-slate-500 mt-2">Start with a letter. Use letters, numbers and underscores.</p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-white">Fields</h3>
                  <button type="button" onClick={addField} className="text-sm text-blue-400 hover:text-blue-300">+ Add field</button>
                </div>
                <div className="space-y-3">
                  {fields.map((field, index) => (
                    <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_150px_auto_auto] gap-3 items-center rounded-lg border border-slate-800 bg-[#0b1120]/60 p-3">
                      <input
                        value={field.name}
                        onChange={(event) => updateField(index, { name: event.target.value })}
                        placeholder="Field name"
                        required
                        className="min-w-0 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                      />
                      <select
                        value={field.type}
                        onChange={(event) => updateField(index, { type: event.target.value })}
                        className="rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                      >
                        <option value="String">String</option>
                        <option value="Number">Number</option>
                        <option value="Boolean">Boolean</option>
                        <option value="Date">Date</option>
                        <option value="ObjectId">ObjectId</option>
                        <option value="Array">Array</option>
                        <option value="Object">Object</option>
                      </select>
                      <label className="flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(event) => updateField(index, { required: event.target.checked })}
                          className="accent-blue-600"
                        />
                        Required
                      </label>
                      <button
                        type="button"
                        onClick={() => removeField(index)}
                        disabled={fields.length === 1}
                        className="text-sm text-red-400 hover:text-red-300 disabled:opacity-30"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                <button type="button" onClick={() => onClose()} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50">
                  {saving ? "Creating..." : "Create collection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </>
  );
}
