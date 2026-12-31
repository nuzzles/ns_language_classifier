//! The npm package exposes these JSON results as typed JavaScript objects.
use ns_language_classifier_n_gram::MODEL;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn languages() -> String {
    serde_json::to_string(&ns_languages::LANGUAGES).unwrap()
}

#[wasm_bindgen]
pub fn predict(text: &str) -> String {
    serde_json::to_string(&MODEL.predict(text)).unwrap()
}

#[wasm_bindgen]
pub fn trigrams(text: &str, limit: usize) -> String {
    serde_json::to_string(&MODEL.trigrams(text, limit)).unwrap()
}
