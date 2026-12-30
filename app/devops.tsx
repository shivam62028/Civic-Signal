"use client";

import { useState } from "react";

type Health = { status: string; database: string; checkedAt: string };

const steps = [
  { number: "01", title: "Source", body: "GitHub keeps the application and model artifacts versioned. Pull requests and pushes to main start CI." },
  { number: "02", title: "Verify", body: "GitHub Actions installs locked dependencies, runs ESLint, and builds the Next.js app on Node 22." },
  { number: "03", title: "Smoke test", body: "CI builds the Docker image, starts Postgres, and checks both portals, the APIs, and ML routing." },
  { number: "04", title: "Promote", body: "Only after both CI jobs pass does GitHub Actions move the verified commit to release. Vercel deploys release to production." },
  { number: "05", title: "Persist", body: "Neon stores production reports. The connection string stays in server environment settings." },
];

export function DevOps() {
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);

  async function checkHealth() {
    setChecking(true);
    setError("");
    try {
      const [liveResponse, response] = await Promise.all([
        fetch("/api/live", { cache: "no-store" }),
        fetch("/api/health", { cache: "no-store" }),
      ]);
      setLive(liveResponse.ok);
      const result = await response.json() as Health;
      setHealth(result);
      if (!liveResponse.ok || !response.ok) setError("A runtime check failed. Check Vercel logs and the Neon connection.");
    } catch {
      setLive(false);
      setHealth(null);
      setError("The runtime checks could not be reached.");
    } finally {
      setChecking(false);
    }
  }

  return <section className="panel devops" id="devops" aria-labelledby="devops-heading">
    <div className="panel-header devops-header"><div><div className="devops-kicker">Delivery & operations</div><h2 className="panel-title" id="devops-heading">DevOps in this project</h2><p className="panel-description">A repeatable build, an integration check, and a clear release path.</p></div><span className="devops-chip">GitHub → CI → Vercel → Neon</span></div>
    <div className="devops-body">
      <ol className="devops-flow">{steps.map((step) => <li key={step.number}><span className="devops-step">{step.number}</span><h3>{step.title}</h3><p>{step.body}</p></li>)}</ol>
      <div className="devops-bottom">
        <div className="devops-health"><div><h3>Runtime checks</h3><p>Liveness checks the app process. Readiness checks the database. Neither endpoint returns credentials or report data.</p></div><div className="devops-health-actions"><button type="button" className="secondary-btn" onClick={() => void checkHealth()} disabled={checking}>{checking ? "Checking…" : "Run health checks"}</button><span className={`devops-status ${live ? "is-ok" : error ? "is-error" : ""}`} role="status">{checking ? "Checking" : live ? "API responding" : error ? "API check failed" : "Not checked"}</span><span className={`devops-status ${health?.status === "ok" ? "is-ok" : error ? "is-error" : ""}`}>{health?.status === "ok" ? "Database connected" : error ? "Database check failed" : "Database not checked"}</span></div>{health?.status === "ok" && <small>Last checked {new Date(health.checkedAt).toLocaleString()}</small>}{error && <p className="devops-error" role="alert">{error}</p>}</div>
        <div className="devops-links"><h3>Explore the implementation</h3><p>Review the pipeline, container setup, smoke test, and recovery runbook.</p><div><a href="https://github.com/shivam62028/Civic-Signal/blob/main/.github/workflows/ci.yml" target="_blank" rel="noreferrer">CI workflow ↗</a><a href="https://github.com/shivam62028/Civic-Signal/blob/main/Dockerfile" target="_blank" rel="noreferrer">Dockerfile ↗</a><a href="https://github.com/shivam62028/Civic-Signal/blob/main/compose.yaml" target="_blank" rel="noreferrer">Local stack ↗</a><a href="https://github.com/shivam62028/Civic-Signal/blob/main/docs/operations.md" target="_blank" rel="noreferrer">Operations guide ↗</a></div></div>
      </div>
      <p className="devops-note">The production branch tracks release. GitHub requires passing CI checks on that protected branch, and the pipeline triggers Vercel after promotion.</p>
    </div>
  </section>;
}
