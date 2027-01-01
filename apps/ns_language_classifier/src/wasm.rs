use ns_language_classifier_chat::{Prediction, wasm::init_once};
use ns_language_classifier_linear::LinearModel;
use ns_languages::{
    LANGUAGES, Language,
    features::{grams, tokens},
};
use serde::Serialize;
use std::sync::OnceLock;
use tsify::{Ts, Tsify};
use wasm_bindgen::prelude::*;

#[derive(Serialize, Tsify)]
pub struct Trigram {
    text: String,
    weights: [f32; LANGUAGES.len()],
}

#[wasm_bindgen]
pub struct NetspeakClassifierLinear(&'static LinearModel);

#[wasm_bindgen]
impl NetspeakClassifierLinear {
    #[wasm_bindgen(constructor)]
    pub fn new(weights: &[u8]) -> Result<Self, JsError> {
        static MODEL: OnceLock<LinearModel> = OnceLock::new();
        init_once(&MODEL, || LinearModel::decode(weights)).map(Self)
    }

    #[wasm_bindgen(getter)]
    pub fn languages(&self) -> Result<Vec<Ts<Language>>, JsError> {
        Ok(LANGUAGES
            .iter()
            .map(Tsify::into_ts)
            .collect::<Result<_, _>>()?)
    }

    pub fn predict(&self, text: &str) -> Result<Ts<Prediction>, JsError> {
        Ok(self.0.predict(text).into_ts()?)
    }

    pub fn trigrams(&self, text: &str, limit: usize) -> Result<Vec<Ts<Trigram>>, JsError> {
        let mut result = Vec::new();
        for word in tokens(text) {
            if result.len() >= limit {
                break;
            }
            grams(&word, |[a, b, c, _], n| {
                if n == 3 && a != '^' && c != '$' && result.len() < limit {
                    result.push(
                        Trigram {
                            text: [a, b, c].iter().collect(),
                            weights: self.0.trigram_weights([a, b, c]),
                        }
                        .into_ts(),
                    );
                }
            });
        }
        Ok(result.into_iter().collect::<Result<_, _>>()?)
    }
}
