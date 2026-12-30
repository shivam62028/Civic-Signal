"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function WorkerLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signIn(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/worker/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Sign-in failed.");
      router.push("/worker");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Sign-in failed."); }
    finally { setBusy(false); }
  }

  return <main className="worker-login"><div className="worker-login-card"><span className="resident-kicker">Civic Signal · staff access</span><h1>Worker sign in</h1><p>Sign in to review reports and update their status. Access is limited to authorized city staff.</p><form onSubmit={(event) => void signIn(event)}><label htmlFor="worker-username">Username</label><input id="worker-username" autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} /><label htmlFor="worker-password">Password</label><input id="worker-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />{error && <p className="error" role="alert">{error}</p>}<button className="primary-btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></form><Link href="/">← Resident portal</Link></div></main>;
}
