export const CATEGORIES = ["Roads", "Sanitation", "Noise", "Streetlights", "Water", "Parks", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

export function reviewReasons(suggestion: { category: string; confidence: number; modelVersion: string }, duplicateOf: string | null = null) {
  const reasons: string[] = [];
  if (duplicateOf) reasons.push("Possible duplicate");
  if (suggestion.category === "Other") reasons.push("No specific department matched");
  if (suggestion.modelVersion === "keyword-fallback") reasons.push("Keyword fallback used");
  if (suggestion.confidence < 75) reasons.push("Routing score below 75% — staff review required");
  return reasons;
}

const keywords: Record<Exclude<Category, "Other">, string[]> = {
  Roads: ["pothole", "road", "street", "sidewalk", "pavement", "traffic", "crosswalk", "asphalt"],
  Sanitation: ["trash", "garbage", "rubbish", "litter", "dumping", "waste", "bin", "recycling"],
  Noise: ["noise", "loud", "music", "construction", "horn", "party", "barking"],
  Streetlights: ["streetlight", "street light", "lamp", "lighting", "dark", "light pole"],
  Water: ["water", "leak", "flood", "drain", "sewer", "pipe", "hydrant"],
  Parks: ["park", "playground", "tree", "bench", "grass", "garden"],
};

export function suggestCategory(text: string): { category: Category; confidence: number; matched: string[] } {
  const normalized = text.toLowerCase();
  const scores = Object.entries(keywords).map(([category, words]) => ({
    category: category as Category,
    matched: words.filter((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(normalized)),
  })).sort((a, b) => b.matched.length - a.matched.length);
  const best = scores[0];
  if (!best || best.matched.length === 0) return { category: "Other", confidence: 0, matched: [] };
  const runnerUp = scores[1]?.matched.length ?? 0;
  const confidence = Math.min(95, 60 + best.matched.length * 12 - runnerUp * 10);
  return { category: best.category, confidence, matched: best.matched };
}

const stopWords = new Set(["the", "and", "for", "with", "near", "from", "this", "that", "there", "have", "been", "very", "please", "street", "road"]);
function tokens(value: string) {
  return new Set(value.toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => word.length > 2 && !stopWords.has(word)) ?? []);
}

export function duplicateScore(a: { title: string; description: string; address: string; borough: string }, b: { title: string; description: string; address: string; borough: string }): number {
  if (a.borough !== b.borough) return 0;
  const x = tokens(`${a.title} ${a.description}`);
  const y = tokens(`${b.title} ${b.description}`);
  const intersection = [...x].filter((word) => y.has(word)).length;
  const union = new Set([...x, ...y]).size;
  const textScore = union ? intersection / union : 0;
  const addressScore = a.address.trim().toLowerCase() === b.address.trim().toLowerCase() ? 0.35 : 0;
  return Math.min(1, textScore * 0.65 + addressScore);
}
