"use client";

import { useState } from "react";

type AuthenticationProps = {
  projectId: string;
};

type Endpoint = {
  name: string;
  method: string;
  path: string;
  description: string;
};

export default function Authentication({ projectId }: AuthenticationProps) {
  const [copied, setCopied] = useState("");

  const basePath = `/api/projects/${projectId}/auth`;

  const endpoints: Endpoint[] = [
    {
      name: "Register",
      method: "POST",
      path: `${basePath}/register`,
      description: "Create a new user account.",
    },
    {
      name: "Login",
      method: "POST",
      path: `${basePath}/login`,
      description: "Authenticate an existing user.",
    },
    {
      name: "Refresh Token",
      method: "POST",
      path: `${basePath}/refresh`,
      description: "Refresh the access token using the HttpOnly cookie.",
    },
    {
      name: "Logout",
      method: "POST",
      path: `${basePath}/logout`,
      description: "Revoke the current session.",
    },
    {
      name: "Current User",
      method: "GET",
      path: `${basePath}/me`,
      description: "Get the currently authenticated user.",
    },
  ];

  async function copyText(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-white">Authentication</h2>
          <p className="text-sm text-slate-400 mt-1">
            Manage authentication and session security for this project.
          </p>
        </div>

        <span className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          API configured
        </span>
      </div>

      {/* Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#111c31] p-5">
          <p className="text-sm text-slate-400">Authentication method</p>
          <h3 className="text-lg font-semibold text-white mt-3">
            Email & Password
          </h3>
          <p className="text-xs text-slate-500 mt-2">
            User authentication with secure password hashing.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111c31] p-5">
          <p className="text-sm text-slate-400">Access token lifetime</p>
          <h3 className="text-lg font-semibold text-white mt-3">15 minutes</h3>
          <p className="text-xs text-slate-500 mt-2">
            Short-lived JWT access tokens.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111c31] p-5">
          <p className="text-sm text-slate-400">Session inactivity</p>
          <h3 className="text-lg font-semibold text-white mt-3">30 minutes</h3>
          <p className="text-xs text-slate-500 mt-2">
            Session expires after 30 minutes without activity.
          </p>
        </div>
      </div>

      {/* Configuration */}
      <div className="rounded-xl border border-slate-800 bg-[#111c31] overflow-hidden">
        <div className="p-5 border-b border-slate-800">
          <h3 className="font-semibold text-white">Security configuration</h3>
          <p className="text-sm text-slate-400 mt-1">
            Current authentication implementation.
          </p>
        </div>

        <div className="divide-y divide-slate-800">
          <ConfigRow
            label="Registration"
            value="Open registration"
            description="Visitors can create their own accounts."
          />

          <ConfigRow
            label="Password hashing"
            value="Argon2id"
            description="Passwords are stored as secure hashes."
          />

          <ConfigRow
            label="Access tokens"
            value="JWT / Bearer"
            description="Access tokens are sent through the Authorization header."
          />

          <ConfigRow
            label="Refresh tokens"
            value="HttpOnly Cookie"
            description="Refresh tokens are not exposed to JavaScript."
          />

          <ConfigRow
            label="Refresh token rotation"
            value="Enabled"
            description="A new refresh token is issued when refreshing a session."
          />

          <ConfigRow
            label="Session storage"
            value="Project database"
            description="Each project stores its own users and sessions."
          />
        </div>
      </div>

      {/* API Endpoints */}
      <div className="rounded-xl border border-slate-800 bg-[#111c31] overflow-hidden">
        <div className="p-5 border-b border-slate-800">
          <h3 className="font-semibold text-white">API Endpoints</h3>
          <p className="text-sm text-slate-400 mt-1">
            Authentication endpoints for this project.
          </p>
        </div>

        <div className="divide-y divide-slate-800">
          {endpoints.map((endpoint) => (
            <div
              key={endpoint.name}
              className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <span
                    className={`text-xs font-semibold rounded px-2 py-1 ${
                      endpoint.method === "GET"
                        ? "bg-emerald-950 text-emerald-400"
                        : "bg-blue-950 text-blue-400"
                    }`}
                  >
                    {endpoint.method}
                  </span>

                  <h4 className="font-medium text-white">{endpoint.name}</h4>
                </div>

                <p className="text-sm text-slate-400 mt-2">
                  {endpoint.description}
                </p>

                <code className="block text-xs text-slate-300 mt-3 break-all">
                  {endpoint.path}
                </code>
              </div>

              <button
                type="button"
                onClick={() => copyText(endpoint.path, endpoint.name)}
                className="shrink-0 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition"
              >
                {copied === endpoint.name ? "Copied!" : "Copy URL"}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Usage */}
      <div className="rounded-xl border border-blue-900/60 bg-blue-950/20 p-5">
        <h3 className="font-semibold text-white">
          Using authentication in your application
        </h3>

        <p className="text-sm text-slate-400 mt-2">
          After login or registration, use the returned access token for
          protected API requests.
        </p>

        <div className="mt-4 rounded-lg bg-[#0b1120] border border-slate-800 p-4">
          <code className="text-sm text-blue-300 break-all">
            Authorization: Bearer YOUR_ACCESS_TOKEN
          </code>

          <button
            type="button"
            onClick={() =>
              copyText(
                "Authorization: Bearer YOUR_ACCESS_TOKEN",
                "authorization",
              )
            }
            className="block text-xs text-slate-400 hover:text-white mt-3"
          >
            {copied === "authorization" ? "Copied!" : "Copy header"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfigRow({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <div>
        <p className="text-sm font-medium text-white">{label}</p>
        <p className="text-xs text-slate-500 mt-1">{description}</p>
      </div>

      <span className="text-sm text-emerald-400 sm:text-right">{value}</span>
    </div>
  );
}
