"use client";

import { useCallback, useEffect, useState } from "react";
import CollectionFieldsEditor from "./components/CollectionFieldEditor";
import CreateCollectionModal from "./components/CreateCollectionModal";
import Authentication from "./components/Authentication";

type Project = {
  _id: string;
  name: string;
  slug: string;
  databaseName: string;
  description?: string;
  createdAt: string;
};

type CollectionField = {
  name: string;
  type: string;
  required: boolean;
};

type Collection = {
  _id: string;
  name: string;
  fields: CollectionField[];
};

type DocumentRecord = {
  _id: string;
  [key: string]: unknown;
};

const navigation = [
  { name: "Overview", icon: "◫" },
  { name: "Collections", icon: "▤" },
  { name: "API Explorer", icon: "⌘" },
  { name: "Authentication", icon: "♙" },
  { name: "Users & Roles", icon: "♧" },
  { name: "Settings", icon: "⚙" },
];

function getErrorMessage(data: any, fallback: string) {
  return data?.error || data?.message || fallback;
}

function getCollectionsFromResponse(data: any): Collection[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.collections)) return data.collections;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function getDocumentsFromResponse(data: any): DocumentRecord[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.documents)) return data.documents;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function formatValue(value: unknown) {
  if (value === null || value === undefined) return "—";

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

export default function ProjectClient({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");

  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [collectionsError, setCollectionsError] = useState("");
  const [selectedCollection, setSelectedCollection] =
    useState<Collection | null>(null);

  const [createCollectionOpen, setCreateCollectionOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [newCollectionFields, setNewCollectionFields] = useState<
    CollectionField[]
  >([{ name: "name", type: "String", required: true }]);
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [createCollectionError, setCreateCollectionError] = useState("");

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<DocumentRecord | null>(
    null,
  );
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [page, setPage] = useState(0);
  const pageSize = 50;

  const loadCollections = useCallback(async () => {
    try {
      setCollectionsLoading(true);
      setCollectionsError("");

      const response = await fetch(`/api/projects/${id}/collections`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "Failed to load collections"));
      }

      const result = getCollectionsFromResponse(data);
      setCollections(result);

      if (selectedCollection) {
        const updated = result.find(
          (collection) => collection.name === selectedCollection.name,
        );

        if (updated) setSelectedCollection(updated);
      }
    } catch (err) {
      setCollectionsError(
        err instanceof Error ? err.message : "Failed to load collections",
      );
    } finally {
      setCollectionsLoading(false);
    }
  }, [id]);

  const loadDocuments = useCallback(async () => {
    if (!selectedCollection) return;

    try {
      setDocumentsLoading(true);
      setDocumentsError("");

      const url =
        `/api/admin/projects/${id}/collections/` +
        `${encodeURIComponent(selectedCollection.name)}` +
        `?limit=${pageSize}&skip=${page * pageSize}`;

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "Failed to load documents"));
      }

      setDocuments(getDocumentsFromResponse(data));
    } catch (err) {
      setDocumentsError(
        err instanceof Error ? err.message : "Failed to load documents",
      );
    } finally {
      setDocumentsLoading(false);
    }
  }, [id, selectedCollection, page]);

  useEffect(() => {
    let cancelled = false;

    async function loadProject() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`/api/projects/${id}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to load project");
        }

        if (!cancelled) setProject(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Something went wrong");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProject();

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (activeTab === "Collections") {
      loadCollections();
    }
  }, [activeTab, loadCollections]);

  useEffect(() => {
    if (activeTab === "Collections" && selectedCollection) {
      loadDocuments();
    }
  }, [activeTab, selectedCollection, loadDocuments]);

  function openNewCollectionModal() {
    setNewCollectionName("");
    setNewCollectionFields([{ name: "name", type: "String", required: true }]);
    setCreateCollectionError("");
    setCreateCollectionOpen(true);
  }

  function updateNewCollectionField(
    index: number,
    updates: Partial<CollectionField>,
  ) {
    setNewCollectionFields((current) =>
      current.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...updates } : field,
      ),
    );
  }

  function addNewCollectionField() {
    setNewCollectionFields((current) => [
      ...current,
      { name: "", type: "String", required: false },
    ]);
  }

  function removeNewCollectionField(index: number) {
    setNewCollectionFields((current) =>
      current.length > 1
        ? current.filter((_, fieldIndex) => fieldIndex !== index)
        : current,
    );
  }

  async function createCollection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = newCollectionName.trim();
    const validName = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;

    if (!validName.test(trimmedName)) {
      setCreateCollectionError(
        "Collection name must start with a letter and contain only letters, numbers, and underscores (max 64 characters).",
      );
      return;
    }

    if (newCollectionFields.length === 0) {
      setCreateCollectionError("Add at least one field.");
      return;
    }

    const normalizedFields = newCollectionFields.map((field) => ({
      ...field,
      name: field.name.trim(),
    }));

    const invalidField = normalizedFields.find(
      (field) => !validName.test(field.name) || field.name === "_id",
    );

    if (invalidField) {
      setCreateCollectionError(
        "Each field must start with a letter and contain only letters, numbers, and underscores.",
      );
      return;
    }

    const fieldNames = normalizedFields.map((field) => field.name);
    if (new Set(fieldNames).size !== fieldNames.length) {
      setCreateCollectionError("Field names must be unique.");
      return;
    }

    try {
      setCreatingCollection(true);
      setCreateCollectionError("");

      const response = await fetch(`/api/projects/${id}/collections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          fields: normalizedFields,
        }),
      });

      const responseText = await response.text();
      let data: any = {};

      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "Failed to create collection"));
      }

      setCreateCollectionOpen(false);
      setNewCollectionName("");
      setNewCollectionFields([
        { name: "name", type: "String", required: true },
      ]);
      await loadCollections();
    } catch (err) {
      setCreateCollectionError(
        err instanceof Error ? err.message : "Failed to create collection",
      );
    } finally {
      setCreatingCollection(false);
    }
  }

  function openCreateModal() {
    if (!selectedCollection) return;

    const initialValues: Record<string, string> = {};

    selectedCollection.fields.forEach((field) => {
      initialValues[field.name] = field.type === "Boolean" ? "false" : "";
    });

    setFormValues(initialValues);
    setEditingDocument(null);
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(document: DocumentRecord) {
    if (!selectedCollection) return;

    const initialValues: Record<string, string> = {};

    selectedCollection.fields.forEach((field) => {
      const value = document[field.name];

      if (field.type === "Boolean") {
        initialValues[field.name] = String(Boolean(value));
      } else if (value === null || value === undefined) {
        initialValues[field.name] = "";
      } else if (typeof value === "object") {
        initialValues[field.name] = JSON.stringify(value);
      } else {
        initialValues[field.name] = String(value);
      }
    });

    setFormValues(initialValues);
    setEditingDocument(document);
    setFormError("");
    setModalOpen(true);
  }

  function convertFormValues() {
    if (!selectedCollection) return {};

    const result: Record<string, unknown> = {};

    for (const field of selectedCollection.fields) {
      const value = formValues[field.name] ?? "";

      if (field.required && value.trim() === "") {
        throw new Error(`${field.name} is required`);
      }

      if (value.trim() === "") continue;

      switch (field.type) {
        case "String":
          result[field.name] = value;
          break;

        case "Number": {
          const numberValue = Number(value);

          if (!Number.isFinite(numberValue)) {
            throw new Error(`${field.name} must be a valid number`);
          }

          result[field.name] = numberValue;
          break;
        }

        case "Boolean":
          result[field.name] = value === "true";
          break;

        case "Date": {
          const dateValue = new Date(value);

          if (Number.isNaN(dateValue.getTime())) {
            throw new Error(`${field.name} must be a valid date`);
          }

          result[field.name] = dateValue.toISOString();
          break;
        }

        case "Object":
        case "Array": {
          let parsed: unknown;

          try {
            parsed = JSON.parse(value);
          } catch {
            throw new Error(`${field.name} must contain valid JSON`);
          }

          if (field.type === "Array" && !Array.isArray(parsed)) {
            throw new Error(`${field.name} must be a JSON array`);
          }

          if (
            field.type === "Object" &&
            (parsed === null ||
              Array.isArray(parsed) ||
              typeof parsed !== "object")
          ) {
            throw new Error(`${field.name} must be a JSON object`);
          }

          result[field.name] = parsed;
          break;
        }

        case "ObjectId":
          result[field.name] = value;
          break;

        default:
          result[field.name] = value;
      }
    }

    return result;
  }

  async function saveDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCollection) return;

    try {
      setSaving(true);
      setFormError("");

      const body = convertFormValues();

      const baseUrl =
        `/api/admin/projects/${id}/collections/` +
        encodeURIComponent(selectedCollection.name);

      const url = editingDocument
        ? `${baseUrl}/${editingDocument._id}`
        : baseUrl;

      const response = await fetch(url, {
        method: editingDocument ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "Failed to save document"));
      }

      setModalOpen(false);
      setEditingDocument(null);
      await loadDocuments();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save document",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteDocument(documentId: string) {
    if (!selectedCollection) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this document? This action cannot be undone.",
    );

    if (!confirmed) return;

    try {
      setDeletingId(documentId);
      setDocumentsError("");

      const response = await fetch(
        `/api/admin/projects/${id}/collections/` +
          `${encodeURIComponent(selectedCollection.name)}/${documentId}`,
        { method: "DELETE" },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "Failed to delete document"));
      }

      await loadDocuments();
    } catch (err) {
      setDocumentsError(
        err instanceof Error ? err.message : "Failed to delete document",
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0b1120] flex items-center justify-center text-slate-300">
        Loading project...
      </main>
    );
  }

  if (error || !project) {
    return (
      <main className="min-h-screen bg-[#0b1120] flex items-center justify-center text-red-400">
        {error || "Project not found"}
      </main>
    );
  }

  const totalDocuments = documents.length;

  return (
    <main className="min-h-screen bg-[#0b1120] text-slate-200 flex">
      <aside className="w-64 shrink-0 border-r border-slate-800 bg-[#0f172a] p-5 flex flex-col">
        <a href="/" className="text-2xl font-bold text-white mb-10">
          Unibaza<span className="text-blue-500">.</span>
        </a>

        <div className="mb-8">
          <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">
            Current project
          </p>
          <div className="rounded-lg border border-slate-700 bg-slate-800/60 p-3">
            <p className="font-semibold text-white">{project.name}</p>
            <p className="text-xs text-slate-400 mt-1">{project.slug}</p>
          </div>
        </div>

        <p className="text-xs uppercase tracking-wider text-slate-500 mb-3">
          Project
        </p>

        <nav className="space-y-1">
          {navigation.map((item) => (
            <button
              key={item.name}
              onClick={() => setActiveTab(item.name)}
              className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                activeTab === item.name
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span>{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="mt-auto pt-6 border-t border-slate-800">
          <a href="/" className="text-sm text-slate-400 hover:text-white">
            ← Back to projects
          </a>
        </div>
      </aside>

      <section className="flex-1 min-w-0">
        <header className="h-16 border-b border-slate-800 flex items-center justify-between px-8">
          <div className="text-sm text-slate-400">
            Projects / <span className="text-white">{project.name}</span>
          </div>

          <div className="text-xs text-emerald-400 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Project active
          </div>
        </header>

        <div className="max-w-6xl mx-auto p-8">
          <div className="mb-8">
            <p className="text-sm text-blue-400 mb-2">{activeTab}</p>
            <h1 className="text-3xl font-bold text-white">
              {activeTab === "Overview" ? project.name : activeTab}
            </h1>
            <p className="text-slate-400 mt-2">
              {activeTab === "Overview"
                ? project.description || "Manage your project and database."
                : `Manage ${activeTab.toLowerCase()} for this project.`}
            </p>
          </div>

          {activeTab === "Overview" ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 mb-8">
                <div className="rounded-xl border border-slate-800 bg-[#111c31] p-5">
                  <p className="text-sm text-slate-400">Project status</p>
                  <p className="text-2xl font-semibold text-emerald-400 mt-3">
                    Active
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#111c31] p-5">
                  <p className="text-sm text-slate-400">Database</p>
                  <p className="text-lg font-semibold text-white mt-3 break-all">
                    {project.databaseName}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#111c31] p-5">
                  <p className="text-sm text-slate-400">Project created</p>
                  <p className="text-lg font-semibold text-white mt-3">
                    {new Date(project.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#111c31] p-6">
                <h2 className="text-lg font-semibold text-white mb-5">
                  Project information
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <p className="text-xs text-slate-500 mb-2">Project ID</p>
                    <p className="text-sm text-slate-200 break-all">
                      {project._id}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 mb-2">Slug</p>
                    <p className="text-sm text-slate-200">{project.slug}</p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 mb-2">Database name</p>
                    <p className="text-sm text-slate-200 break-all">
                      {project.databaseName}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 mb-2">Description</p>
                    <p className="text-sm text-slate-200">
                      {project.description || "No description"}
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : activeTab === "Collections" ? (
            <div className="space-y-6">
              {selectedCollection ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <button
                        onClick={() => {
                          setSelectedCollection(null);
                          setDocuments([]);
                          setPage(0);
                        }}
                        className="text-sm text-blue-400 hover:text-blue-300 mb-3"
                      >
                        ← All collections
                      </button>
                      <h2 className="text-2xl font-semibold text-white">
                        {selectedCollection.name}
                      </h2>
                      <p className="text-sm text-slate-400 mt-1">
                        {selectedCollection.fields.length} fields
                      </p>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={loadDocuments}
                        disabled={documentsLoading}
                        className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                      >
                        ↻ Refresh
                      </button>
                      <button
                        onClick={openCreateModal}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
                      >
                        + Add document
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#111c31] overflow-hidden">
                    <CollectionFieldsEditor
                      projectId={id}
                      collection={selectedCollection}
                      onSaved={(updatedCollection) => {
                        setSelectedCollection(updatedCollection);
                        setCollections((current) =>
                          current.map((item) =>
                            item.name === updatedCollection.name
                              ? updatedCollection
                              : item,
                          ),
                        );
                      }}
                    />

                    <div className="p-5 border-b border-slate-800 flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-white">Documents</h3>
                        <p className="text-xs text-slate-500 mt-1">
                          Showing {totalDocuments} documents on this page
                        </p>
                      </div>
                    </div>

                    {documentsError && (
                      <div className="m-5 rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
                        {documentsError}
                      </div>
                    )}

                    {documentsLoading ? (
                      <div className="p-10 text-center text-slate-400">
                        Loading documents...
                      </div>
                    ) : documents.length === 0 ? (
                      <div className="p-10 text-center">
                        <p className="text-slate-300 font-medium">
                          No documents found
                        </p>
                        <p className="text-sm text-slate-500 mt-2">
                          Add your first document to this collection.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-900/60 text-slate-400">
                            <tr>
                              {selectedCollection.fields.map((field) => (
                                <th
                                  key={field.name}
                                  className="px-5 py-3 font-medium whitespace-nowrap"
                                >
                                  {field.name}
                                </th>
                              ))}
                              <th className="px-5 py-3 font-medium text-right">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {documents.map((document) => (
                              <tr
                                key={document._id}
                                className="hover:bg-slate-800/30"
                              >
                                {selectedCollection.fields.map((field) => (
                                  <td
                                    key={field.name}
                                    className="px-5 py-4 text-slate-300 max-w-64 truncate"
                                    title={formatValue(document[field.name])}
                                  >
                                    {formatValue(document[field.name])}
                                  </td>
                                ))}
                                <td className="px-5 py-4">
                                  <div className="flex justify-end gap-3">
                                    <button
                                      onClick={() => openEditModal(document)}
                                      className="text-blue-400 hover:text-blue-300"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() =>
                                        deleteDocument(document._id)
                                      }
                                      disabled={deletingId === document._id}
                                      className="text-red-400 hover:text-red-300 disabled:opacity-50"
                                    >
                                      {deletingId === document._id
                                        ? "Deleting..."
                                        : "Delete"}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="p-4 border-t border-slate-800 flex justify-between items-center">
                      <button
                        disabled={page === 0 || documentsLoading}
                        onClick={() =>
                          setPage((current) => Math.max(0, current - 1))
                        }
                        className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-30 hover:bg-slate-800"
                      >
                        Previous
                      </button>
                      <span className="text-xs text-slate-500">
                        Page {page + 1}
                      </span>
                      <button
                        disabled={
                          documents.length < pageSize || documentsLoading
                        }
                        onClick={() => setPage((current) => current + 1)}
                        className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-30 hover:bg-slate-800"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold text-white">
                        Your collections
                      </h2>
                      <p className="text-sm text-slate-400 mt-1">
                        Manage the data structures in this project.
                      </p>
                    </div>

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={loadCollections}
                        disabled={collectionsLoading}
                        className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                      >
                        ↻ Refresh
                      </button>
                      <button
                        type="button"
                        onClick={openNewCollectionModal}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
                      >
                        + Create collection
                      </button>
                    </div>
                  </div>

                  {collectionsError && (
                    <div className="rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">
                      {collectionsError}
                    </div>
                  )}

                  {collectionsLoading ? (
                    <div className="rounded-xl border border-slate-800 bg-[#111c31] p-10 text-center text-slate-400">
                      Loading collections...
                    </div>
                  ) : collections.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-[#111c31] p-10 text-center">
                      <div className="text-4xl mb-4">▤</div>
                      <h3 className="text-lg font-semibold text-white">
                        No collections yet
                      </h3>
                      <p className="text-sm text-slate-400 mt-2">
                        Create a collection to start storing documents.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {collections.map((collection) => (
                        <button
                          key={collection._id || collection.name}
                          onClick={() => {
                            setSelectedCollection(collection);
                            setPage(0);
                            setDocuments([]);
                          }}
                          className="text-left rounded-xl border border-slate-800 bg-[#111c31] p-5 hover:border-blue-500/60 hover:bg-[#15213a] transition"
                        >
                          <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center text-xl">
                              ▤
                            </div>
                            <span className="text-xs text-slate-500">
                              Collection
                            </span>
                          </div>
                          <h3 className="text-lg font-semibold text-white mt-4">
                            {collection.name}
                          </h3>
                          <p className="text-sm text-slate-400 mt-1">
                            {collection.fields?.length || 0} fields
                          </p>
                          <p className="text-sm text-blue-400 mt-5">
                            Open collection →
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : activeTab === "Authentication" ? (
            <Authentication projectId={id} />
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#111c31] p-8">
              <h2 className="text-lg font-semibold text-white mb-2">
                {activeTab}
              </h2>
              <p className="text-slate-400">
                This section is ready for implementation.
              </p>
            </div>
          )}
        </div>
      </section>

      <CreateCollectionModal
        open={createCollectionOpen}
        onClose={() => {
          if (!creatingCollection) setCreateCollectionOpen(false);
        }}
        onSubmit={createCollection}
        name={newCollectionName}
        setName={setNewCollectionName}
        fields={newCollectionFields}
        updateField={updateNewCollectionField}
        addField={addNewCollectionField}
        removeField={removeNewCollectionField}
        error={createCollectionError}
        saving={creatingCollection}
      />

      {modalOpen && selectedCollection && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-700 bg-[#111c31] shadow-2xl">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {editingDocument ? "Edit document" : "Add document"}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  Collection: {selectedCollection.name}
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white text-xl"
              >
                ×
              </button>
            </div>

            <form onSubmit={saveDocument} className="p-6 space-y-5">
              {selectedCollection.fields.map((field) => (
                <div key={field.name}>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    {field.name}
                    {field.required && (
                      <span className="text-red-400 ml-1">*</span>
                    )}
                    <span className="text-xs text-slate-500 ml-2">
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
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2.5 text-white font-mono text-sm outline-none focus:border-blue-500"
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

              {formError && (
                <div className="rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-300">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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
    </main>
  );
}
