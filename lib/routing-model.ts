import model from "./routing-model.json";
import { suggestCategory, type Category } from "./triage";

const vocabulary: Record<string, number> = model.vocabulary;

export function predictRoute(text: string) {
  const counts = new Map<number, number>();
  const add = (feature: string) => {
    const index = vocabulary[feature];
    if (index !== undefined) counts.set(index, (counts.get(index) ?? 0) + 1);
  };
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    add("w:" + word);
    const framed = "^" + word + "$";
    for (let i = 0; i <= framed.length - 3; i++) add("c:" + framed.slice(i, i + 3));
  }

  if (!counts.size) return { category: "Other" as Category, confidence: 0, modelVersion: model.version, candidates: [] };
  const vector = Array.from(counts, ([index, count]) => ({
    index,
    value: (1 + Math.log(count)) * model.idf[index],
  }));
  const norm = Math.hypot(...vector.map(({ value }) => value));
  const logits = model.weights.map((weights, label) =>
    vector.reduce((sum, { index, value }) => sum + weights[index] * value / norm, model.intercept[label])
  );
  const best = logits.indexOf(Math.max(...logits));
  const denominator = logits.reduce((sum, logit) => sum + Math.exp(logit - logits[best]), 0);
  const candidates = logits.map((logit, index) => ({
    category: model.classes[index] as Category,
    score: 100 * Math.exp(logit - logits[best]) / denominator,
  })).sort((a, b) => b.score - a.score).slice(0, 3);
  return {
    category: model.classes[best] as Category,
    confidence: Math.round(100 / denominator),
    modelVersion: model.version,
    candidates,
  };
}

export function routeComplaint(text: string, prediction = predictRoute(text)) {
  const baseline = suggestCategory(text);
  // A generic "Other" prediction should not hide a plainly named city asset.
  // Keep the fallback reviewable rather than presenting it as a confident model result.
  const explicitAssets = new Set(["pothole", "sidewalk", "crosswalk", "asphalt", "garbage", "rubbish", "litter", "recycling", "streetlight", "street light", "sewer", "hydrant", "playground"]);
  if (prediction.category === "Other" && baseline.matched.some((word) => explicitAssets.has(word))) {
    return { ...baseline, modelVersion: "keyword-fallback" };
  }
  if (prediction.confidence >= 45) return prediction;
  return { ...baseline, modelVersion: "keyword-fallback" };
}
