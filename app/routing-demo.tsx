"use client";

import { useEffect, useState, type FormEvent } from "react";
import audit from "../lib/routing-audit.json";
import metrics from "../lib/routing-metrics.json";

type Result = {
  model: { category: string; confidence: number; candidates: { category: string; score: number }[] };
  baseline: { category: string; matched: string[] };
  routing: { category: string; modelVersion: string };
  reviewReasons: string[];
};

const examples = [
  { label: "Streetlight", text: "Street light out at the intersection." },
  { label: "Mixed signals", text: "Water is pooling in a pothole beside the crosswalk." },
  { label: "Vague report", text: "Something needs attention near the entrance." },
];

const percent = (value: number) => (value * 100).toFixed(1) + "%";

export function RoutingDemo() {
  const [text, setText] = useState("Street light out at the intersection.");
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [livePerformance, setLivePerformance] = useState<{ reviewed: number; agreed: number; agreement: number | null } | null>(null);

  useEffect(() => {
    void fetch("/api/worker/ml-performance", { cache: "no-store" }).then((response) => response.ok ? response.json() as Promise<{ reviewed: number; agreed: number; agreement: number | null }> : null).then((data) => setLivePerformance(data)).catch(() => {});
  }, []);

  async function predict(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(undefined);
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/routing-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) throw new Error("Could not score this report. Try again.");
      setResult(await response.json() as Result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not score this report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel model-lab" id="model" aria-labelledby="model-heading">
      <div className="panel-header">
        <div>
          <h2 className="panel-title" id="model-heading">Routing model demo</h2>
          <p className="panel-description">Compare a trained classifier with keyword routing without filing a report.</p>
        </div>
      </div>
      <div className="model-lab-grid">
        <form onSubmit={predict} className="model-demo-form">
          <label htmlFor="model-text">Sample complaint</label>
          <div className="model-examples" aria-label="Example descriptions">
            {examples.map((example) => <button key={example.label} type="button" className="secondary-btn"
              aria-pressed={text === example.text} disabled={busy} onClick={() => {
                setText(example.text);
                setResult(undefined);
                setError("");
              }}>{example.label}</button>)}
          </div>
          <textarea id="model-text" value={text} onChange={(event) => {
            setText(event.target.value);
            setResult(undefined);
          }} disabled={busy} required minLength={5} maxLength={2121} />
          <button className="primary-btn" disabled={busy}>{busy ? "Scoring…" : "Compare predictions"}</button>
          {error && <p className="error" role="alert">{error}</p>}
          {result && (
            <div className="model-result" role="status">
              <dl>
                <div><dt>Trained model</dt><dd>{result.model.category} · {result.model.confidence}% score</dd></div>
                <div><dt>Keyword rules</dt><dd>{result.baseline.category}{result.baseline.matched.length > 0 && ` · ${result.baseline.matched.join(", ")}`}</dd></div>
                <div><dt>Portal suggestion</dt><dd>{result.routing.category}{result.routing.modelVersion === "keyword-fallback" ? " (keyword fallback)" : ""}</dd></div>
                <div><dt>Intake decision</dt><dd>{result.reviewReasons.length ? "Needs review" : "New"}{result.reviewReasons.length > 0 && ` · ${result.reviewReasons.join(", ")}`}</dd></div>
              </dl>
              {result.model.candidates.length > 0 && <div className="insight-breakdown model-candidates">
                <h3>Top model scores</h3>
                <ul>{result.model.candidates.map(({ category, score }) => <li key={category}>
                  <div><span>{category}</span><strong>{score.toFixed(1)}%</strong></div>
                  <progress value={score} max={100} aria-label={`${category} score`} />
                </li>)}</ul>
              </div>}
            </div>
          )}
        </form>
        <div className="model-benchmark">
          <h3>Independent NYC 311 test</h3>
          <p><strong>{percent(audit.modelCorrect / audit.eligible)} model accuracy</strong> on {audit.eligible.toLocaleString("en-US")} described requests filed November 22 through December 5, 2026, after the training snapshot ended.</p>
          <p>The deployed routing policy, including keyword fallback, scored {percent(audit.routedCorrect / audit.eligible)}. Among {audit.unseen} requests with descriptions absent from training, the model classified {audit.unseenCorrect} correctly.</p>
          <h3>Development benchmark</h3>
          <p>
            <strong>{percent(metrics.temporal.accuracy)} accuracy</strong> across {metrics.temporal.testRows.toLocaleString("en-US")} later requests,
            compared with {percent(metrics.temporal.priorAccuracy)} for the previous model trained on the same earlier records.
          </p>
          <p>
            {percent(metrics.temporal.seenRows / metrics.temporal.testRows)} of these requests used wording seen during training.
          </p>
          <h3>Unseen wording benchmark</h3>
          <p>Five folds grouped by wording, across {metrics.evaluatedExamples} distinct description and category pairs.</p>
          <table>
            <thead><tr><th scope="col">Method</th><th scope="col">Macro F1</th><th scope="col">Accuracy</th></tr></thead>
            <tbody>
              <tr><th scope="row">Trained model</th><td>{percent(metrics.classifier.macroF1)}</td><td>{percent(metrics.classifier.accuracy)}</td></tr>
              <tr><th scope="row">Keyword rules</th><td>{percent(metrics.keywordRules.macroF1)}</td><td>{percent(metrics.keywordRules.accuracy)}</td></tr>
            </tbody>
          </table>
          <p>Freeform reports may perform differently. The score measures how strongly the model favors its top category.</p>
          <h3>Freeform resident feedback</h3>
          <p>{livePerformance?.reviewed ? `${livePerformance.agreed} of ${livePerformance.reviewed} staff-checked reports kept the model's suggested category (${percent(livePerformance.agreement!)} agreement). This is operational feedback, not independent test accuracy.` : "Collecting staff-checked resident reports. A freeform accuracy claim needs a separate labeled test set."}</p>
          <a href={metrics.source} target="_blank" rel="noreferrer">View the NYC 311 dataset on Kaggle</a>
        </div>
      </div>
    </section>
  );
}
