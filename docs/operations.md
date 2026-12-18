# Civic Signal operations guide

## Architecture and delivery

```text
Developer → GitHub main ───────────────→ Vercel production (Next.js UI + API)
                │                                    │
                └→ GitHub Actions CI                  └→ Neon Postgres
                   npm ci → lint → build                  DATABASE_URL
                   Docker image → Compose + Postgres
                   liveness + readiness + API smoke test
```

GitHub Actions runs `.github/workflows/ci.yml` for pushes to `main`, pull requests, and manual dispatches. The `verify` job installs exact locked dependencies on Node 22, lints, and builds. The dependent `container-smoke` job builds the standalone Docker image, starts the app with a disposable Postgres container, and runs `scripts/smoke.mjs`. The script waits for readiness, then checks liveness, the database-backed complaints API, both portal pages, and an ML routing prediction. Failure logs are retained in the Actions output; CI removes the disposable stack afterward.

Vercel independently builds and deploys `main`; a successful CI run is **not currently required** before a Vercel deployment. Protect `main` and require both CI jobs before merging if a strict gate is needed. The Docker image is a reproducible self-hosting exercise, not the image Vercel runs.

Vercel hosts the Next.js UI and API in one project with repository root `./`. The `ml` directory contains training and audit scripts; it is not a separate production service. The deployed model artifact is loaded by the API for routing, while complaint records live in Neon Postgres. The Docker build sets `CONTAINER_BUILD=1` so `next.config.ts` produces a standalone server only for that image; Vercel uses its normal build output. The image uses a multi-stage build and runs as the non-root `node` user.

## Run the container stack locally

```powershell
docker compose up -d --build --wait
npm run smoke
docker compose logs --tail=100 app
docker compose down
```

The app is at `http://localhost:3000`. Compose gives Postgres a named volume so data survives `docker compose down`; use `docker compose down -v` only when you intentionally want to discard the local demo database. The local password in `compose.yaml` is for this isolated demo, and Postgres has no host port. Set a different secret and network boundary for any shared environment. Docker is optional for the production Vercel deployment.

## Environment and data

- Connect the project's Neon database in Vercel Storage. The integration supplies `DATABASE_URL` to the Vercel environment. Do not commit the URL or paste it into client code.
- The application reads `DATABASE_URL` on the server. `db/index.ts` creates the complaints table on its first database request. This is sufficient for the current schema, but schema changes need versioned migrations before this becomes a production service.
- Production and preview deployments are connected to the database integration. Verify branch behavior in Vercel Storage before using previews for write tests; do not assume they are isolated from production data.
- Neon Free currently includes 1 GB database storage and 100 CU-hours per project per month. Monitor usage in Neon and Vercel. Free limits and provider terms can change.

## Deploy and verify

1. Open a pull request and review the CI result, model impact, and any database change.
2. Merge to `main` to trigger the Vercel build. Check that the new deployment says **Ready** and is assigned to the production domain.
3. Open `/api/live` and `/api/health` on the deployment. Liveness `200` means the app responds. Readiness `200` with `status: "ok"` means the API reached Postgres; `503` means the database check failed. Neither endpoint returns credentials or complaint data.
4. Check the portal loads reports, submit a clearly marked test report, reload to verify persistence, and move the test report to Resolved. There is no delete control in the current portal.
5. If a check fails, inspect Vercel build logs for build problems and runtime logs for API errors. Check the Neon integration and `DATABASE_URL` in Vercel settings; redeploy after changing environment variables.

The health endpoints are on-demand diagnostics, not an uptime monitor or alerting system. Avoid probing database readiness so frequently that the free database stays awake continuously.

## Recover from a bad release

Use Vercel's deployment history to roll back or promote the last known good deployment, then fix the source and redeploy. A Vercel rollback changes application code; it does not undo writes or schema changes in Postgres. For data recovery, use Neon restore capabilities and verify the restore window before relying on it. Keep separate database backups for more demanding use.

## Interview talking points and current limits

- **Repeatable builds:** `npm ci` installs the versions from `package-lock.json`; CI and Vercel both run a Next.js production build.
- **Container delivery:** The Dockerfile separates dependency installation, build, and runtime stages. Compose starts a local database and healthchecks both services; CI exercises the assembled stack.
- **Secrets:** `DATABASE_URL` is managed by the Vercel/Neon integration and accessed only by server code.
- **Health and diagnosis:** `/api/live` checks the process; `/api/health` tests the database connection without revealing secrets. Logs and provider dashboards are the current diagnostic tools.
- **Release recovery:** Vercel supports reverting code deployments. Database recovery is a separate operation.
- **Next improvements:** require CI checks before merge, add versioned database migrations, protect staff actions with authentication, set up uptime alerts, and define backup and restore drills. These are not implemented yet.
