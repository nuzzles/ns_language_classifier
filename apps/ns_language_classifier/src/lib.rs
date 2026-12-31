//! Native callers use the built-in model. The browser supplies the weights.

#[cfg(not(target_arch = "wasm32"))]
use ns_language_classifier_n_gram::MODEL;

#[cfg(not(target_arch = "wasm32"))]
pub fn predict(text: &str) -> String {
    serde_json::to_string(&MODEL.predict(text)).unwrap()
}

#[cfg(target_arch = "wasm32")]
mod browser {
    use ns_language_classifier_chat::wasm::init_once;
    use ns_language_classifier_n_gram::{Model, Prediction, Trigram};
    use ns_languages::{LANGUAGES, Language};
    use std::sync::OnceLock;
    use tsify::{Ts, Tsify};
    use wasm_bindgen::prelude::*;

    // The model borrows tables from the downloaded archive. Store both together.
    self_cell::self_cell! {
        struct OwnedModel {
            owner: Box<[u8]>,
            #[covariant]
            dependent: Model,
        }
    }

    #[wasm_bindgen]
    pub struct NetspeakClassifierNgram(&'static OwnedModel);

    #[wasm_bindgen]
    impl NetspeakClassifierNgram {
        #[wasm_bindgen(constructor)]
        pub fn new(weights: Box<[u8]>) -> Result<Self, JsError> {
            static MODEL: OnceLock<OwnedModel> = OnceLock::new();
            init_once(&MODEL, || {
                OwnedModel::try_new(weights, |bytes| Model::from_bytes(bytes))
            })
            .map(Self)
        }

        #[wasm_bindgen(getter)]
        pub fn languages(&self) -> Result<Vec<Ts<Language>>, JsError> {
            Ok(LANGUAGES
                .iter()
                .map(Tsify::into_ts)
                .collect::<Result<_, _>>()?)
        }

        pub fn predict(&self, text: &str) -> Result<Ts<Prediction>, JsError> {
            Ok(self.0.borrow_dependent().predict(text).into_ts()?)
        }

        pub fn trigrams(&self, text: &str, limit: usize) -> Result<Vec<Ts<Trigram>>, JsError> {
            Ok(self
                .0
                .borrow_dependent()
                .trigrams(text, limit)
                .iter()
                .map(Tsify::into_ts)
                .collect::<Result<_, _>>()?)
        }
    }
}
