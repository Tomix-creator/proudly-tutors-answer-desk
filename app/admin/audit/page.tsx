"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface AuditRow {
  id: number;
  userEmail: string;
  rolesSnapshot: string[];
  questionText: string;
  outcome: string;
  chunkIds: number[];
  distanceScores: number[];
  createdAt: string;
}

export default function AdminAuditPage() {
  const router = useRouter();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [person, setPerson] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function fetchLogs() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (person.trim()) params.set("person", person.trim());
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    const res = await fetch(`/api/admin/audit?${params.toString()}`);
    if (res.status === 401) {
      router.push("/");
      return;
    }
    if (res.status === 403) {
      setError("Access denied: you do not hold the view_audit_log permission.");
      setLoading(false);
      return;
    }
    const data = await res.json();
    setLogs(data.logs || []);
    setLoading(false);
  }

  useEffect(() => {
    fetchLogs();
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>Proudly Tutors</div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Admin Compliance</div>
        </div>
        <nav className="sidebar-nav">
          <Link href="/desk" className="nav-link">
            Answer Desk
          </Link>
          <Link href="/admin/audit" className="nav-link active">
            Audit Log
          </Link>
          <Link href="/admin/roles" className="nav-link">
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
          <h1 style={{ margin: "0 0 6px", fontSize: 20 }}>Retrieval &amp; Refusal Audit Log</h1>
          <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--muted)" }}>
            Every question and refusal recorded with caller, live roles, retrieved chunk IDs,
            cosine distances, and UTC timestamp.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchLogs();
            }}
            style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "end" }}
          >
            <label style={{ flex: "1 1 200px", fontSize: 12 }}>
              Person (email)
              <input
                className="input"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="parent@proudlytutors.demo"
              />
            </label>
            <label style={{ flex: "0 1 160px", fontSize: 12 }}>
              From Date
              <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label style={{ flex: "0 1 160px", fontSize: 12 }}>
              To Date
              <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <button className="btn btn-primary" type="submit">
              Filter
            </button>
          </form>
        </section>

        {error && (
          <div className="card" style={{ color: "var(--danger)", background: "var(--danger-bg)" }}>
            {error}
          </div>
        )}

        <section className="card table-wrap">
          {loading ? (
            <div style={{ fontSize: 14, color: "var(--muted)" }}>Loading audit log...</div>
          ) : logs.length === 0 ? (
            <div style={{ fontSize: 14, color: "var(--muted)" }}>No matching audit records yet.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Time (UTC)</th>
                  <th>Caller &amp; Roles</th>
                  <th>Question</th>
                  <th>Outcome</th>
                  <th>Chunks &amp; Distances</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((row) => (
                  <tr key={row.id}>
                    <td style={{ fontFamily: "monospace", whiteSpace: "nowrap" }}>
                      {new Date(row.createdAt).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td>
                      <div>{row.userEmail}</div>
                      <div style={{ marginTop: 4 }}>
                        <span className="badge">{row.rolesSnapshot.join(", ") || "none"}</span>
                      </div>
                    </td>
                    <td>{row.questionText}</td>
                    <td>
                      <span className={`badge ${row.outcome === "refused" ? "badge-warn" : ""}`}>
                        {row.outcome}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace" }}>
                      {row.chunkIds.length === 0
                        ? "[]"
                        : row.chunkIds
                            .map((id, i) => `#${id} (${row.distanceScores[i]?.toFixed(4)})`)
                            .join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
    </div>
  );
}
