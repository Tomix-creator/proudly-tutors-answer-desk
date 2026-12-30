"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface ManagedUser {
  id: number;
  email: string;
  fullName: string;
  roles: string[];
  activeSessions: number;
}

const ALL_ROLES = ["parent_student", "tutor", "admin"] as const;

export default function AdminRolesPage() {
  const router = useRouter();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadUsers() {
    setError(null);
    const res = await fetch("/api/admin/roles");
    if (res.status === 401) {
      router.push("/");
      return;
    }
    if (res.status === 403) {
      setError("Access denied: you do not hold the manage_roles permission.");
      return;
    }
    const data = await res.json();
    setUsers(data.users || []);
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function toggleRole(userId: number, roleName: string, currentlyHas: boolean) {
    setStatusMsg(null);
    const action = currentlyHas ? "revoke" : "assign";
    const res = await fetch("/api/admin/roles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, roleName, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Update failed.");
      return;
    }
    setStatusMsg(
      `${action.toUpperCase()} '${roleName}' on user #${userId} at ${data.timestamp} (takes effect on next request)`
    );
    await loadUsers();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>Proudly Tutors</div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Live Role Revocation</div>
        </div>
        <nav className="sidebar-nav">
          <Link href="/desk" className="nav-link">
            Answer Desk
          </Link>
          <Link href="/admin/audit" className="nav-link">
            Audit Log
          </Link>
          <Link href="/admin/roles" className="nav-link active">
            Manage Roles
          </Link>
          <button
            type="button"
            className="nav-link"
            style={{ background: "none", border: "none", textAlign: "left", cursor: "pointer" }}
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </nav>
      </aside>

      <main className="main-area" style={{ display: "grid", gap: 20, alignContent: "start" }}>
        <section className="card">
          <h1 style={{ margin: "0 0 6px", fontSize: 20 }}>Live Role Management (Immediate Revocation)</h1>
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
            Revoking a role deletes the row from <code>user_roles</code>. Active sessions stay in
            place, yet access drops on the very next request without editing any knowledge cards.
          </p>
          {statusMsg && (
            <div
              style={{
                marginTop: 12,
                padding: "10px 12px",
                borderRadius: 8,
                background: "var(--accent)",
                color: "var(--brand)",
                fontFamily: "monospace",
                fontSize: 12,
              }}
            >
              {statusMsg}
            </div>
          )}
          {error && (
            <div
              style={{
                marginTop: 12,
                padding: "10px 12px",
                borderRadius: 8,
                background: "var(--danger-bg)",
                color: "var(--danger)",
                fontSize: 13,
              }}
            >
              {error}
            </div>
          )}
        </section>

        <section className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Live Sessions</th>
                <th>Roles (Click to Toggle Immediately)</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.fullName}</strong>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{u.email}</div>
                  </td>
                  <td style={{ fontFamily: "monospace" }}>{u.activeSessions}</td>
                  <td>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {ALL_ROLES.map((role) => {
                        const has = u.roles.includes(role);
                        return (
                          <button
                            key={role}
                            type="button"
                            className={`btn ${has ? "btn-danger" : "btn-secondary"}`}
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            onClick={() => toggleRole(u.id, role, has)}
                          >
                            {has ? `Revoke ${role}` : `Assign ${role}`}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
