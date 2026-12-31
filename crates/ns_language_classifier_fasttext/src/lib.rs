//! Both ranking modes share the same quantized lid.176 model.
use fasttext::FastText;
use ns_language_classifier_chat::{self as chat, Prediction, Vote};
use ns_languages::{LANGUAGES, Language, features::tokens};

pub fn supported(code: &str) -> Option<Language> {
    LANGUAGES.into_iter().find(|lang| lang.code() == code)
}

pub struct Detector(FastText);

impl Detector {
    pub fn load(mut bytes: &[u8]) -> Result<Self, String> {
        let ft = FastText::load(&mut bytes).map_err(|e| e.to_string())?;
        let dict = ft.dict();
        if dict.nlabels() != 176
            || !LANGUAGES.iter().all(|lang| {
                (0..176).any(|i| {
                    dict.get_label(i)
                        .ok()
                        .and_then(|s| s.strip_prefix("__label__"))
                        == Some(lang.code())
                })
            })
        {
            return Err("expected fastText lid.176 weights with en, fr and fa labels".into());
        }
        Ok(Self(ft))
    }

    pub fn predict_chat(&self, text: &str, restrict: bool) -> Prediction {
        // A short word like "on" can win English in an otherwise French
        // message. Let a confident phrase break ties on weak word evidence.
        let words: Vec<_> = tokens(text).collect();
        let context = if words.len() > 1 {
            self.vote(&words.join(" "), restrict, 0.70)
        } else {
            Vote::Unknown
        };
        let detector = if restrict {
            chat::Detector::Restricted
        } else {
            chat::Detector::FastText
        };
        chat::predict(detector, text, |word| {
            let short = word.chars().count() <= 3;
            let minimum = match context {
                Vote::Language(_) if short => 0.15,
                _ if short => 0.60,
                _ => 0.20,
            };
            let vote = self.vote(word, restrict, minimum);
            match (vote, &context) {
                (Vote::Language(lang), Vote::Language(hint)) if lang != *hint && short => {
                    Vote::Neutral
                }
                (Vote::Unsupported, Vote::Language(_)) => Vote::Unknown,
                (other, _) => other,
            }
        })
    }

    fn vote(&self, text: &str, restrict: bool, minimum: f32) -> Vote {
        let ranked = self
            .0
            .predict(text, if restrict { 176 } else { 1 }, minimum);
        for item in ranked {
            if let Some(lang) = item.label.strip_prefix("__label__").and_then(supported) {
                return Vote::Language(lang);
            }
            if !restrict {
                // Weak matches across 176 languages are common for isolated words.
                return if item.prob >= 0.60 {
                    Vote::Unsupported
                } else {
                    Vote::Unknown
                };
            }
        }
        Vote::Unknown
    }

    // Asking for just the winner avoids sorting the other 175 labels.
    pub fn detect(&self, text: &str, restrict: bool) -> Option<String> {
        let k = if restrict { 176 } else { 1 };
        self.0
            .predict(text, k, 0.0)
            .into_iter()
            .find_map(|prediction| {
                let code = prediction.label.strip_prefix("__label__")?;
                (!restrict || supported(code).is_some()).then(|| code.to_owned())
            })
    }
}

#[cfg(target_arch = "wasm32")]
mod browser {
    use super::{Detector as Model, Prediction};
    use std::sync::OnceLock;
    use tsify::{Ts, Tsify};
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub struct FastTextClassifier(&'static Model);

    #[wasm_bindgen]
    impl FastTextClassifier {
        #[wasm_bindgen(constructor)]
        pub fn new(weights: &[u8]) -> Result<Self, JsError> {
            static MODEL: OnceLock<Model> = OnceLock::new();
            super::chat::wasm::init_once(&MODEL, || Model::load(weights)).map(Self)
        }

        pub fn predict(
            &self,
            text: &str,
            restrict: Option<bool>,
        ) -> Result<Ts<Prediction>, JsError> {
            Ok(self
                .0
                .predict_chat(text, restrict.unwrap_or(false))
                .into_ts()?)
        }

        pub fn detect(&self, text: &str, restrict: Option<bool>) -> Option<String> {
            self.0.detect(text, restrict.unwrap_or(false))
        }
    }
}
