export interface Prediction {
  label: string;
  /** One count per language, in the order of Classifier.languages. */
  votes: number[];
  /** Includes words that abstained. */
  words: number;
}

export interface Trigram {
  text: string;
  counts: number[];
}

export interface Classifier {
  languages: string[];
  predict(text: string): Prediction;
  trigrams(text: string, limit?: number): Trigram[];
}

export function loadClassifier(bytes?: BufferSource): Promise<Classifier>;
