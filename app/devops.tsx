"use client";

import { useState } from "react";

type Health = { status: string; database: string; checkedAt: string };

const steps = [
  { number: "01", title: "Source", body: "GitHub keeps the application and model artifacts versioned. Pull requests and pushes to main start CI." },
  { number: "02", title: "Verify", body: "GitHub Actions installs from the lockfile, runs ESLint, and builds the Next.js application on Node 22." },
  { number: "03", title: "Deploy", body: "Vercel builds the GitHub main branch and serves the portal and API. Project settings supply environment variables." },
  { number: "04", title: "Persist", body: "The API writes reports to Neon Postgres. DATABASE_URL stays in Vercel settings, outside the repository." },
];

export function DevOps() {
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");

  async function checkHealth() {
    setChecking(true);
    setError("");
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      const result = await response.json() as Health;
      setHealth(result);
      if (!response.ok) setError("The database did not respond. Check Vercel runtime logs and the Neon connection.");
    } catch {
      setHealth(null);
      setError("The health endpoint could not be reached.");
    } finally {
      setChecking(false);
    }
  }

  return <section className="panel devops" id="devops" aria-labelledby="devops-heading">
    <div className="panel-header devops-header"><div><div className="devops-kicker">Delivery & operations</div><h2 className="panel-title" id="devops-heading">DevOps in this project</h2><p className="panel-description">From a Git commit to a running complaint service.</p></div><span className="devops-chip">GitHub → Vercel → Neon</span></div>
    <div className="devops-body">
      <ol className="devops-flow">{steps.map((step) => <li key={step.number}><span className="devops-step">{step.number}</span><h3>{step.title}</h3><p>{step.body}</p></li>)}</ol>
      <div className="devops-bottom">
        <div className="devops-health"><div><h3>Runtime health</h3><p>Checks that the API can reach Postgres. The response exposes no credentials or report data.</p></div><div className="devops-health-actions"><button type="button" className="secondary-btn" onClick={() => void checkHealth()} disabled={checking}>{checking ? "Checking…" : "Run health check"}</button><span className={`devops-status ${health?.status === "ok" ? "is-ok" : error ? "is-error" : ""}`} role="status">{checking ? "Checking" : health?.status === "ok" ? "Database connected" : error ? "Check failed" : "Not checked"}</span></div>{health?.status === "ok" && <small>Last checked {new Date(health.checkedAt).toLocaleString()}</small>}{error && <p className="devops-error" role="alert">{error}</p>}</div>
        <div className="devops-links"><h3>Explore the implementation</h3><p>The operations guide covers deployments, environment variables, logs, rollback, and current limits.</p><div><a href="https://github.com/shivam62028/Civic-Signal/blob/main/.github/workflows/ci.yml" target="_blank" rel="noreferrer">View CI workflow ↗</a><a href="https://github.com/shivam62028/Civic-Signal/blob/main/docs/operations.md" target="_blank" rel="noreferrer">Read operations guide ↗</a><a href="/api/health" target="_blank" rel="noreferrer">Open health JSON ↗</a></div></div>
      </div>
      <p className="devops-note">CI and Vercel builds run independently. Branch protection and release approvals are future improvements.</p>
    </div>
  </section>;
}
