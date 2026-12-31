import type { Label } from "ns-language-classifier/policy";

export function title(text: string) {
  return text[0].toUpperCase() + text.slice(1);
}

const reasons = {
  mixed_text: "Mixed languages",
  ambiguous_text: "Ambiguous text",
  non_linguistic: "Non-linguistic",
  shorthand: "Shorthand",
  unsupported_language: "Unsupported language",
  unknown_language: "Unknown language",
};

export function displayName(label: Label) {
  if (label.kind === "transliteration") return title(label.value) + " (transliterated)";
  if (label.kind === "language") return title(label.value);
  return reasons[label.value];
}
