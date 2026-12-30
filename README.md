# Civic Signal

A civic complaint intake and triage platform with two distinct views. Residents file and track complaints at `/`; workers review, reclassify, and resolve reports at `/worker`.

## Resident and worker flows

- **Resident portal (`/`)**: describe the issue, check the address on the map, submit the complaint, save the reference ID, and look up its status. Residents do not see the worker queue or its resolution controls.
- **Worker workspace (`/worker`)**: review incoming reports, inspect ML routing and map evidence, filter the queue, update categories, and move reports through review, progress, and resolution. The interview demo lives here.
- **Status API (`/api/track/[id]`)**: returns only the title, borough, category, status, and timestamps for a known report reference.

The worker page and report-list/update APIs require a signed, eight-hour worker session. `worker` accounts can move reports into progress or resolved; `admin` accounts can also change categories and move reports to review. This remains an interview prototype, not an authorized municipal service.

## Map and location checks

The portal opens with an interactive OpenStreetMap base map. NYC Planning GeoSearch places the entered street address. For descriptions mentioning sewage, sewers, drains, catch basins, stormwater, or flooding, the server queries the NYC DEP [Citywide Catch Basins dataset](https://data.cityofnewyork.us/Environment/NYCDEP-Citywide-Catch-Basins/2w2g-fk3i) for mapped catch basins within 120 metres. The form requires a map check before submission. The server repeats that check and stores the coordinates and check status with the report. Reports with an unlocated address or no nearby mapped basin enter staff review. Existing reports without coordinates remain visible in the queue.

This is **location evidence only**. A mapped catch basin does not prove a sewage blockage, leak, or underground pipe connection. A missing basin does not disprove the complaint. Other issue types get an address check, because this release does not have verified public asset layers for them. Upstream geocoding or asset lookup failures also route to human review. The map is for decision support, not automatic rejection.

Map sources: [NYC Planning GeoSearch](https://geosearch.planninglabs.nyc/docs/), [NYC DEP catch basins](https://data.cityofnewyork.us/Environment/NYCDEP-Citywide-Catch-Basins/2w2g-fk3i), and [OpenStreetMap](https://www.openstreetmap.org/copyright).

For a complete explanation of the architecture, ML evaluation, DevOps setup, limitations, and interview questions, read the [project and interview guide (PDF)](docs/Civic-Signal-Project-Guide.pdf).
To regenerate it after updating the project, install `reportlab` and run `python scripts/generate-project-guide.py`.

## Current scope

- Staff workspace with durable reports in PostgreSQL.
- NYC borough and address entry, category suggestions, duplicate links, search, queue filters, and sorting.
- Human review of every routing suggestion before dispatch. No city agency integration yet.
- Trained routing with keyword fallback and similarity rules for possible duplicates.
- Queue insights show the open workload, possible duplicates, resolution share, and breakdowns by borough and category.
- Optional JPEG/PNG/WebP evidence (1 MB maximum) is stored in Postgres and only served to signed-in workers. Residents can give an email address for status updates.
- SLA deadlines, daily escalation, report audit events, database-backed rate limits, and protected Prometheus metrics are included.

## Interview walkthrough

1. Show the resident portal at `/`: check a sample address, explain the map evidence, and point out the report reference and tracking flow. Sign in at `/worker/login`, then click **Launch interview demo**. Six sample reports use the same routing API as the model lab. Demo edits stay in the current page and reset on exit or reload.
2. Open the preselected duplicate and follow **Open matching report**. Show the assigned category, the original suggestion, and why the report was flagged.
3. Change a category or mark a report resolved. Use the queue filters, then scroll to **Queue insights** to see how the totals change.
4. In **Model**, compare the trained classification, keyword matches, and intake decision. Discuss the **98.50%** overall result together with the **42 of 76** correct predictions on previously unseen descriptions.
5. Exit the demo to return to the live workspace. The DevOps section can check the live database connection.

## Run locally

Set `DATABASE_URL`, `WORKER_SESSION_SECRET` (at least 32 characters), and `WORKER_USERS_JSON` in `.env.local`, then run:

```powershell
npm ci
npm run build
npm run dev
```

Create a salted password hash with `WORKER_PASSWORD` and `node scripts/create-worker-user.mjs <username> <worker|admin>`. Put one or more returned objects in a JSON array in `WORKER_USERS_JSON`. Never commit production passwords, hashes, or session keys. The database tables are created on the first request. On Vercel, connect Postgres and set the worker secrets, `CRON_SECRET`, and `METRICS_TOKEN` as project environment variables. Set `RESEND_API_KEY` and `NOTIFICATION_FROM_EMAIL` to enable email; without them, status updates still work but no email is sent.

## DevOps and deployment

The worker portal's DevOps section shows the source → CI → release → Vercel → Neon path. GitHub Actions installs locked dependencies, lints, builds, then runs an integration smoke test with Postgres. Only a successful workflow promotes `main` to `release` and triggers its private Vercel Deploy Hook. Vercel tracks `release` as its production branch. GitHub branch protection requires both CI checks on `release` and blocks force pushes and deletion.

To exercise the same container stack locally, install Docker and run:

```powershell
docker compose up -d --build --wait
npm run smoke
docker compose down
```

For local Prometheus and Grafana, run `docker compose --profile monitoring up -d --build --wait`. Prometheus is at `localhost:9090`; Grafana is at `localhost:3001` with local-only `admin` / `civic-local-only` credentials. Change those before exposing either service. The metrics API requires a bearer token. Photo storage in Postgres consumes database capacity; monitor its size and move evidence to object storage for larger deployments.

The Compose password is only for the local demo database. The database is not published on a host port. See the [operations guide](docs/operations.md) for the service diagram, failure diagnosis, rollback, and interview talking points.
The local-only worker accounts are `demo` (admin) and `field-worker` (worker), both with password `CivicLocalWorkerPass2026!`. They are defined in `monitoring/local-worker.env` and must never be used for Vercel or a shared deployment.

## Trained complaint routing

The portal runs a TF-IDF logistic regression classifier in the API. Features are words and character trigrams from the issue text. The model was trained on the [NYC 311 Kaggle snapshot](https://www.kaggle.com/datasets/samyakrajbayar/nyc-311-service-requests). Complaint types supply the target categories. Only the descriptor supplies model input. The feature set excludes locations, closure notes, and other outcome fields.

The snapshot contains 200,000 requests from November 3 to 21, 2026. Version 3 weights each descriptor-and-category pair by the fourth root of its request count and uses C=4 with no additional class balancing. It fits the deployed model on 165,058 earlier requests and evaluates it on 34,942 later requests from November 18 to 21. Request-level accuracy was **99.12%**, up from **95.93%** using the prior training configuration on the same dates. The date split was also inspected during model development.

The later requests largely reuse structured wording. Of the 34,942 test requests, 34,921 used a descriptor seen in training. The 21 requests with novel descriptors had 76.19% accuracy. In a separate five-fold benchmark across 707 distinct descriptor-and-category pairs, each normalized descriptor stays in one fold. Version 3 scored **73.83% accuracy** and **53.48% macro F1** there, compared with 70.16% and 55.67% for the previous model. Keyword rules scored 65.63% and 41.92%. Freeform resident submissions require separate evaluation.

New reports use the model unless the highest model score is below 45%, when the API uses keyword rules and flags the report for review. Other categories, scores below 75%, and possible duplicates also enter the review queue. Model scores are uncalibrated. Staff explicitly confirm or correct categories, and their decisions are retained in the audit history; the worker dashboard shows agreement on those checked resident reports. That feedback is not an independent accuracy estimate. A new freeform accuracy claim requires a separate labeled test set.

To reproduce the model, download the source ZIP from Kaggle, keep it outside the tracked source, and run:

```powershell
python -m pip install -r ml/requirements.txt
python ml/train_routing.py outputs/nyc-311-service-requests.zip
```

## Independent test of version 3

The weights were frozen before fetching NYC Open Data requests filed from November 22 through December 5, 2026. All 131,955 requests in the retrieved aggregate had usable descriptors. The serialized TypeScript classifier correctly routed 129,976 (98.50%). The deployed policy, including keyword fallback, correctly routed 129,948 (98.48%). Each request counts once. The benchmark uses the same seven-category mapping as training. Most descriptions recur: among the 76 requests whose normalized descriptor was absent from training, 42 were correct (55.26%). Resident-written narratives need a separate labeled evaluation.

Run `python ml/audit_routing.py outputs/nyc-311-service-requests.zip` to reproduce the results from the committed aggregate snapshot with the project Node and Python dependencies installed. Use `--refresh` to fetch updated counts from NYC Open Data. The archive supplies the training vocabulary for the seen/unseen breakdown.
