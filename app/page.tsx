"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const DEMO_ACCOUNTS = [
  { label: "Parent / Student", email: "parent@proudlytutors.demo", role: "parent_student" },
  { label: "Tutor", email: "tutor@proudlytutors.demo", role: "tutor" },
  { label: "Admin (Tolu)", email: "admin@proudlytutors.demo", role: "admin" },
  { label: "Lead (Tutor + Admin)", email: "lead@proudlytutors.demo", role: "tutor, admin" },
];

export default function HomePage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("parent@proudlytutors.demo");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "login" ? { email, password } : { fullName, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      router.push("/desk");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 880, margin: "40px auto", padding: "0 20px" }}>
      <div style={{ marginBottom: 24 }}>
        <span className="badge">Brief 1 · Authorization Inside Retrieval</span>
        <h1 style={{ margin: "10px 0 6px", fontSize: 28 }}>Proudly Tutors Answer Desk</h1>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 15 }}>
          Sign in to query the Proudly Tutors knowledge base. Your permissions are enforced inside
          the PostgreSQL <code>pgvector</code> search query on every request.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: 20,
        }}
      >
        <section className="card">
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <button
              type="button"
              className={`btn ${mode === "login" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn ${mode === "signup" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
            {mode === "signup" && (
              <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
                <span>Full Name</span>
                <input
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Amaka Obi"
                  required
                />
              </label>
            )}
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              <span>Email</span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              <span>Password</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="ProudlyDemo2026!"
                required
              />
            </label>

            {error && (
              <div
                role="alert"
                style={{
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

            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Parent Account"}
            </button>
          </form>
        </section>

        <section className="card">
          <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>Seeded Demo Accounts</h2>
          <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--muted)" }}>
            Password for all seeded demo accounts: <code>ProudlyDemo2026!</code>
          </p>
          <div style={{ display: "grid", gap: 8 }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="btn btn-secondary"
                style={{ justifyContent: "space-between", textAlign: "left" }}
                onClick={() => {
                  setMode("login");
                  setEmail(acc.email);
                  setPassword("ProudlyDemo2026!");
                  setError(null);
                }}
              >
                <span>
                  <strong>{acc.label}</strong>
                  <br />
                  <small style={{ color: "var(--muted)", fontWeight: 400 }}>{acc.email}</small>
                </span>
                <span className="badge">{acc.role}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
