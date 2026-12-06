"""Audit the frozen runtime on all described requests in a later NYC 311 window."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlencode
import requests

from train_routing import ROOT, ROUTING, HOLDOUT_START, load_examples

API = "https://data.cityofnewyork.us/resource/erm2-nwe9.json"
WHERE = "created_date >= '2026-11-22T00:00:00' AND created_date < '2026-12-06T00:00:00'"
SNAPSHOT = ROOT / "ml" / "audit-counts.json"
FROZEN = "a9b8965facb35ba70ff722259de4d77dfb5f4e7bbe0be0f004e7cc0a7415e3ed"


def fetch(**parameters):
    url = API + "?" + urlencode({"$where": WHERE, **{"$" + k: v for k, v in parameters.items()}})
    response = requests.get(url, timeout=120)
    response.raise_for_status()
    return response.json()


def run(archive, refresh):
    model_hash = sha256((ROOT / "lib/routing-model.json").read_text(encoding="utf-8").replace("\n", "\r\n").encode("utf-8")).hexdigest()
    if model_hash != FROZEN:
        raise ValueError("This audit is pinned to the frozen v3 artifact.")
    if refresh or not SNAPSHOT.exists():
        rows = fetch(select="descriptor,complaint_type,count(*) as n", group="descriptor,complaint_type",
                     order="descriptor,complaint_type", limit=50000)
        if not rows or len(rows) >= 50000:
            raise ValueError("Incomplete or empty NYC snapshot")
        SNAPSHOT.write_text(json.dumps(rows, sort_keys=True) + "\n", encoding="utf-8")
    rows = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    _, training = load_examples(archive)
    known = {text for date, text, _ in training if date < HOLDOUT_START}
    lookup = {kind: label for label, kinds in ROUTING.items() for kind in kinds}
    texts = [r.get("descriptor") or "" for r in rows]
    js = '''
import { buildSync } from "esbuild";
import fs from "node:fs";
const bundle = buildSync({entryPoints:["lib/routing-model.ts"],bundle:true,platform:"node",format:"esm",write:false});
const {predictRoute,routeComplaint} = await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
console.log(JSON.stringify(JSON.parse(fs.readFileSync(0,"utf8")).map(text=>{
  const p=predictRoute(text); return [p.category,routeComplaint(text,p).category];
})));
'''
    out = subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT,
                         input=json.dumps(texts), capture_output=True, text=True, check=True)
    counts = Counter()
    for row, text, (predicted, routed) in zip(rows, texts, json.loads(out.stdout), strict=True):
        n = int(row["n"])
        counts["total"] += n
        kind = row.get("complaint_type")
        phrase = " ".join(re.findall("[a-z0-9]+", text.lower()))
        if not kind or not re.search("[a-z]", phrase):
            counts["missing"] += n
            continue
        label = "Noise" if kind == "Noise" or kind.startswith("Noise - ") else lookup.get(kind, "Other")
        subset = "seen" if phrase in known else "unseen"
        counts[subset] += n
        counts[subset+"Correct"] += n * (predicted == label)
        counts["modelCorrect"] += n * (predicted == label)
        counts["routedCorrect"] += n * (routed == label)
    results = {"start":"2026-11-22","end":"2026-12-05","source":API,"modelSha256":model_hash,
               "snapshotSha256":sha256(SNAPSHOT.read_bytes()).hexdigest(), **counts,
               "eligible": counts["total"]-counts["missing"], "missing":counts["missing"]}
    (ROOT / "lib/routing-audit.json").write_text(json.dumps(results, indent=2)+"\n", encoding="utf-8")
    print(results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    run(args.archive, args.refresh)
