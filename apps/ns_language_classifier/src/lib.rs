//! Native callers use the built-in model. The browser supplies the weights.

#[cfg(not(target_arch = "wasm32"))]
use ns_language_classifier_n_gram::MODEL;

#[cfg(not(target_arch = "wasm32"))]
pub fn predict(text: &str) -> String {
    serde_json::to_string(&MODEL.predict(text)).unwrap()
}

#[cfg(not(target_arch = "wasm32"))]
pub fn trigrams(text: &str, limit: usize) -> String {
    serde_json::to_string(&MODEL.trigrams(text, limit)).unwrap()
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen::prelude::wasm_bindgen)]
pub fn languages() -> String {
    serde_json::to_string(&ns_languages::LANGUAGES).unwrap()
}

#[cfg(target_arch = "wasm32")]
mod browser {
    use ns_language_classifier_n_gram::Model;
    use wasm_bindgen::prelude::*;

    // Keep the downloaded bytes alive for exactly as long as the model
    // that borrows their tables. Dropping the JS handle frees both.
    self_cell::self_cell! {
        struct OwnedModel {
            owner: Box<[u8]>,
            #[covariant]
            dependent: Model,
        }
    }

    #[wasm_bindgen]
    pub struct Classifier(OwnedModel);

    #[wasm_bindgen]
    impl Classifier {
        #[wasm_bindgen(constructor)]
        pub fn new(weights: Box<[u8]>) -> Result<Classifier, JsError> {
            OwnedModel::try_new(weights, |bytes| Model::from_bytes(bytes))
                .map(Classifier)
                .map_err(JsError::new)
        }

        pub fn predict(&self, text: &str) -> String {
            serde_json::to_string(&self.0.borrow_dependent().predict(text)).unwrap()
        }

        pub fn trigrams(&self, text: &str, limit: usize) -> String {
            serde_json::to_string(&self.0.borrow_dependent().trigrams(text, limit)).unwrap()
        }
    }
}
