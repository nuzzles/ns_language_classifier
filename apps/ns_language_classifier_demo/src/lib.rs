use ns_language_classifier_n_gram::Model;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Classifier(Model);

#[wasm_bindgen]
impl Classifier {
    pub fn train() -> Classifier {
        Self(Model::train())
    }

    pub fn languages(&self) -> String {
        serde_json::to_string(&ns_languages::LANGUAGES).unwrap()
    }

    pub fn predict(&self, text: &str) -> String {
        serde_json::to_string(&self.0.predict(text)).unwrap()
    }

    pub fn trigrams(&self, text: &str) -> String {
        serde_json::to_string(&self.0.trigrams(text, 16)).unwrap()
    }
}
