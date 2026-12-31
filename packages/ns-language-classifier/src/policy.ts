/// <reference lib="esnext.disposable" preserve="true" />
import type { Decision, Language, Prediction } from "#classifier-types";

export { languages } from "../dist/languages.js";
export type {
  AmbiguousReason, Calibration, Decision, Label, Language, UnintelligibleReason, UnknownReason,
} from "#classifier-types";

type Evidence = Pick<Prediction, "label" | "calibration">;

/** Language predictions require a score and a validated cutoff for the action. */
export function decide({ label, calibration }: Evidence, target: Language): Decision {
  switch (label.kind) {
    case "language": {
      if (!calibration) return "review";
      const action = label.value === target ? "allow" : "block";
      const cutoff = calibration[action];
      return cutoff !== null && calibration.confidence >= cutoff ? action : "review";
    }
    case "transliteration":
      return label.value === target ? "allow" : "block";
    case "unintelligible":
      return "allow";
    case "unknown":
    case "ambiguous":
      return "review";
  }
}
