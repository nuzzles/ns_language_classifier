//! Shared JSON output for the native CLI and the browser package.

use ns_language_classifier_n_gram::MODEL;
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::wasm_bindgen;

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn languages() -> String {
    serde_json::to_string(&ns_languages::LANGUAGES).unwrap()
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn predict(text: &str) -> String {
    serde_json::to_string(&MODEL.predict(text)).unwrap()
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub fn trigrams(text: &str, limit: usize) -> String {
    serde_json::to_string(&MODEL.trigrams(text, limit)).unwrap()
}
