export const targetFps = 120;
export const budgets = {
  characters: 280,
  messageMs: 1000 / targetFps,
  startupMs: 100,
  compressedBytes: 1_000_000,
};

// Count Unicode code points, matching Rust's chars().count() and Eval.
export function limitMessage(text: string) {
  if (text.length <= budgets.characters) return text;
  let result = "";
  let count = 0;
  for (const character of text) {
    result += character;
    if (++count === budgets.characters) break;
  }
  return result;
}

// Include dense short words and a long unseen token. These probes measure
// runtime at the input limit and never contribute to accuracy.
export const probes = [
  "we go to the next room in a minute ",
  "ça va si on joue ensemble ce soir ? ",
  "بیا با هم بازی کنیم ",
  "go ",
  "abcdefghijklmno",
].map(text => text.repeat(Math.ceil(budgets.characters / text.length)).slice(0, budgets.characters));

export function withinBudget(value: number, limit: number) {
  return value <= limit;
}

// Green at zero, amber at the limit, red at twice the limit or higher.
// The icon still tells users which side of the boundary they are on.
export function budgetScore(amount: number, limit: number) {
  return Math.max(0, 1 - amount / (2 * limit));
}
