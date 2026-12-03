"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Project = {
  id: string;
  name: string;
  slug: string;
  databaseName: string;
  description: string;
  createdAt: string;
};

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const loadProjects = useCallback(async () => {
    try {
      setError("");

      const response = await fetch("/api/projects");
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load projects.");
      }

      setProjects(data.projects);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  async function createProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!name.trim()) return;

    try {
      setCreating(true);
      setError("");

      const response = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          description,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not create project.");
      }

      setProjects((current) => [data.project, ...current]);
      setName("");
      setDescription("");
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white p-6 lg:block">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
            U
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Unibaza</h1>
            <p className="text-xs text-slate-500">Backend Platform</p>
          </div>
        </div>

        <nav className="mt-12 space-y-2">
          <div className="rounded-lg bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-700">
            <span className="mr-3">▦</span>
            Dashboard
          </div>
          <div className="rounded-lg px-4 py-3 text-sm text-slate-600">
            <span className="mr-3">▣</span>
            Projects
          </div>
          <div className="rounded-lg px-4 py-3 text-sm text-slate-600">
            <span className="mr-3">▤</span>
            Databases
          </div>
          <div className="rounded-lg px-4 py-3 text-sm text-slate-600">
            <span className="mr-3">⚙</span>
            Settings
          </div>
        </nav>

        <div className="absolute bottom-6 left-6 right-6 rounded-xl bg-slate-50 p-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-medium text-slate-600">
              MongoDB connected
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">Local development</p>
        </div>
      </aside>

      <main className="lg:ml-64">
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6 lg:px-10">
          <div>
            <p className="text-sm text-slate-500">Workspace</p>
            <h2 className="text-lg font-semibold">Dashboard</h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:block">
              Administrator
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
              A
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl p-6 lg:p-10">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Welcome to Unibaza
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Manage your projects, databases and APIs from one place.
              </p>
            </div>

            <button
              onClick={() => setShowForm(true)}
              className="rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              + Create project
            </button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              title="Total projects"
              value={projects.length.toString()}
              detail="Created in Unibaza"
              icon="▦"
            />
            <StatCard
              title="Databases"
              value={projects.length.toString()}
              detail="One database per project"
              icon="▤"
            />
            <StatCard
              title="Platform status"
              value="Online"
              detail="MongoDB connection active"
              icon="●"
              green
            />
          </div>

          {error && (
            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <section className="mt-10">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">Your projects</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Each project has its own MongoDB database.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                {projects.length} projects
              </span>
            </div>

            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading projects...
              </div>
            ) : projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-2xl text-indigo-600">
                  ▦
                </div>
                <h3 className="mt-4 font-semibold">No projects yet</h3>
                <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
                  Create your first project to get its own database and start
                  building APIs.
                </p>
                <button
                  onClick={() => setShowForm(true)}
                  className="mt-6 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Create your first project
                </button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {projects.map((project) => (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    aria-label={`Open project ${project.name}`}
                    className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-xl text-indigo-600">
                        ▦
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                        Active
                      </span>
                    </div>

                    <h3 className="mt-4 font-semibold">{project.name}</h3>
                    <p className="mt-1 min-h-10 text-sm text-slate-500">
                      {project.description || "No description provided."}
                    </p>

                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <p className="text-xs text-slate-400">DATABASE</p>
                      <p className="mt-1 break-all font-mono text-xs text-slate-700">
                        {project.databaseName}
                      </p>
                      <p className="mt-3 text-xs text-slate-400">
                        Created{" "}
                        {new Date(project.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm font-medium text-indigo-600">
                      <span>Open project</span>
                      <span aria-hidden="true">→</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Create project</h2>
                <p className="mt-1 text-sm text-slate-500">
                  A separate MongoDB database will be created.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <form onSubmit={createProject} className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Project name
                </label>
                <input
                  autoFocus
                  required
                  minLength={2}
                  maxLength={60}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Farm App"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Description
                </label>
                <textarea
                  maxLength={300}
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What is this project about?"
                  className="w-full resize-none rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="rounded-lg bg-indigo-50 p-3 text-xs leading-5 text-indigo-800">
                Unibaza will create a unique database for this project. You can
                manage its collections and API later.
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || name.trim().length < 2}
                  className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  title,
  value,
  detail,
  icon,
  green = false,
}: {
  title: string;
  value: string;
  detail: string;
  icon: string;
  green?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <span
          className={`text-xl ${
            green ? "text-emerald-500" : "text-indigo-500"
          }`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </div>
  );
}
