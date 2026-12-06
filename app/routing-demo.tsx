"use client";

import { useState, type FormEvent } from "react";
import audit from "../lib/routing-audit.json";
import metrics from "../lib/routing-metrics.json";

type Result = {
  model: { category: string; confidence: number };
  baseline: { category: string };
  routing: { category: string; modelVersion: string };
};

const percent = (value: number) => (value * 100).toFixed(1) + "%";

export function RoutingDemo() {
  const [text, setText] = useState("Street light out at the intersection.");
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
          <textarea id="model-text" value={text} onChange={(event) => {
            setText(event.target.value);
            setResult(undefined);
          }} disabled={busy} required minLength={5} maxLength={2121} />
          <button className="primary-btn" disabled={busy}>{busy ? "Scoring…" : "Compare predictions"}</button>
          {error && <p className="error" role="alert">{error}</p>}
          {result && (
            <dl className="model-result" role="status">
              <div><dt>Trained model</dt><dd>{result.model.category} · {result.model.confidence}% score</dd></div>
              <div><dt>Keyword rules</dt><dd>{result.baseline.category}</dd></div>
              <div><dt>Portal suggestion</dt><dd>{result.routing.category}{result.routing.modelVersion === "keyword-fallback" ? " (keyword fallback)" : ""}</dd></div>
            </dl>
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
          <a href={metrics.source} target="_blank" rel="noreferrer">View the NYC 311 dataset on Kaggle</a>
        </div>
      </div>
    </section>
  );
}
