# Civic Signal

A first version of a civic complaint intake and triage platform. Staff can submit reports, review routing suggestions and possible duplicates, correct categories, and move reports through a simple status workflow.

## Current scope

- Private staff workspace with durable reports in Cloudflare D1.
- NYC borough and address entry, category suggestion, duplicate flag, search, and status filter.
- Human review of every routing suggestion before dispatch. No city agency integration yet.
- Trained routing with keyword fallback and similarity rules for possible duplicates.
- The sample report button creates five clearly labeled demo records.

## Run locally

```powershell
npm ci
npm run db:generate
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_even_karma.sql
npm run dev
```

Apply each migration in the drizzle directory in order using the D1 command. The hosted deployment applies committed migrations automatically.

## Trained complaint routing

The portal runs a TF-IDF logistic regression classifier in the API. Features are words and character trigrams from the issue text. The model was trained on the [NYC 311 Kaggle snapshot](https://www.kaggle.com/datasets/samyakrajbayar/nyc-311-service-requests). Complaint types supply the target categories. Only the descriptor supplies model input. The feature set excludes locations, closure notes, and other outcome fields.

The snapshot contains 200,000 requests from November 3 to 21, 2026. Version 3 weights each descriptor-and-category pair by the fourth root of its request count and uses C=4 with no additional class balancing. It fits the deployed model on 165,058 earlier requests and evaluates it on 34,942 later requests from November 18 to 21. Request-level accuracy was **99.12%**, up from **95.93%** using the prior training configuration on the same dates. The date split was also inspected during model development.

The later requests largely reuse structured wording. Of the 34,942 test requests, 34,921 used a descriptor seen in training. The 21 requests with novel descriptors had 76.19% accuracy. In a separate five-fold benchmark across 707 distinct descriptor-and-category pairs, each normalized descriptor stays in one fold. Version 3 scored **73.83% accuracy** and **53.48% macro F1** there, compared with 70.16% and 55.67% for the previous model. Keyword rules scored 65.63% and 41.92%. Freeform resident submissions require separate evaluation.

New reports use the model unless the highest model score is below 45%, when the API uses keyword rules and flags the report for review. Other categories, scores below 65%, and possible duplicates also enter the review queue. Model scores are uncalibrated. The dashboard includes a no-save prediction demo and shows which method produced each stored suggestion.

To reproduce the model, download the source ZIP from Kaggle, keep it outside the tracked source, and run:

```powershell
python -m pip install -r ml/requirements.txt
python ml/train_routing.py outputs/nyc-311-service-requests.zip
```

## Independent test of version 3

The weights were frozen before fetching NYC Open Data requests filed from November 22 through December 5, 2026. All 131,955 requests in the retrieved aggregate had usable descriptors. The serialized TypeScript classifier correctly routed 129,976 (98.50%). The deployed policy, including keyword fallback, correctly routed 129,948 (98.48%). Each request counts once. The benchmark uses the same seven-category mapping as training. Most descriptions recur: among the 76 requests whose normalized descriptor was absent from training, 42 were correct (55.26%). Resident-written narratives need a separate labeled evaluation.

Run `python ml/audit_routing.py outputs/nyc-311-service-requests.zip` to reproduce the results from the committed aggregate snapshot with the project Node and Python dependencies installed. Use `--refresh` to fetch updated counts from NYC Open Data. The archive supplies the training vocabulary for the seen/unseen breakdown.
