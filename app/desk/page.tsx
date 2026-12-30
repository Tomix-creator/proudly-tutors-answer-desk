"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface Caller {
  userId: number;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
}

interface AskResult {
  answer: string;
  outcome: "answered" | "refused";
  auditId: number;
  timestamp: string;
  rolesUsed: string[];
  sources: Array<{ chunkId: number; cardId: number; cardTitle: string; distance: number }>;
}

const SAMPLE_QUESTIONS = [
  "How much is tutoring per hour or per class?",
  "What happens if I need to reschedule a class?",
  "What is Proudly Tutors' gross margin per student hour?",
  "When does Proudly Tutors replace a tutor for rampant missed classes?",
  "Do we use the same Google Meet link every week?",
];

export default function DeskPage() {
  const router = useRouter();
  const [caller, setCaller] = useState<Caller | null>(null);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadMe() {
    const res = await fetch("/api/auth/me");
    if (!res.ok) {
      router.push("/");
      return;
    }
    const data = await res.json();
    setCaller(data.caller);
  }

  useEffect(() => {
    loadMe();
  }, []);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Request failed.");
        return;
      }
      setResult(data);
      // Refresh caller roles in case an Admin revoked/assigned roles live
      await loadMe();
    } catch {
      setError("Network error while querying answer desk.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  const isAdmin = caller?.permissions.includes("view_audit_log");

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>Proudly Tutors</div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>RBAC Answer Desk</div>
        </div>
        <nav className="sidebar-nav">
          <Link href="/desk" className="nav-link active">
            Answer Desk
          </Link>
          {isAdmin && (
            <>
              <Link href="/admin/audit" className="nav-link">
                Audit Log
              </Link>
              <Link href="/admin/roles" className="nav-link">
                Manage Roles
              </Link>
            </>
          )}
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
        <header
          className="card"
          style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}
        >
          <div>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>Signed in as</div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {caller ? `${caller.fullName} (${caller.email})` : "Loading..."}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "var(--muted)" }}>Live DB Roles:</span>
            {caller?.roles.length ? (
              caller.roles.map((r) => (
                <span key={r} className="badge">
                  {r}
                </span>
              ))
            ) : (
              <span className="badge badge-danger">no active roles</span>
            )}
          </div>
        </header>

        <section className="card" style={{ display: "grid", gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>Ask the Answer Desk</h1>
          <form onSubmit={handleAsk} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              className="input"
              style={{ flex: "1 1 260px" }}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about schedules, Google Meet, fees, tutor pay, or escalations..."
              required
            />
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? "Searching..." : "Ask"}
            </button>
          </form>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: 12, padding: "6px 10px", fontWeight: 500 }}
                onClick={() => setQuestion(q)}
              >
                {q}
              </button>
            ))}
          </div>
          {error && (
            <div style={{ color: "var(--danger)", fontSize: 13 }} role="alert">
              {error}
            </div>
          )}
        </section>

        {result && (
          <section className="card" style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <span className={`badge ${result.outcome === "refused" ? "badge-warn" : ""}`}>
                outcome: {result.outcome} · audit #{result.auditId}
              </span>
              <span style={{ fontSize: 12, color: "var(--muted)", fontFamily: "monospace" }}>
                roles checked in SQL: [{result.rolesUsed.join(", ")}]
              </span>
            </div>
            <div style={{ fontSize: 15, whiteSpace: "pre-wrap" }}>{result.answer}</div>
            {result.sources.length > 0 && (
              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 6 }}>
                  Authorized Chunks Retrieved From PostgreSQL:
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {result.sources.map((s) => (
                    <li key={s.chunkId}>
                      <strong>{s.cardTitle}</strong> (chunk #{s.chunkId}, cosine distance{" "}
                      <code>{s.distance}</code>)
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
