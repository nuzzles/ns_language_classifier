export function grade(score: number | null) {
  if (score === null) return {};
  const low = score < 0.5 ? "var(--poor)" : "var(--fair)";
  const high = score < 0.5 ? "var(--fair)" : "var(--good)";
  const weight = score < 0.5 ? score * 2 : (score - 0.5) * 2;
  return { color: `color-mix(in oklab, ${low}, ${high} ${weight * 100}%)` };
}
