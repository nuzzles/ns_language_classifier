//! Lingua bundles the three language models into the binary.
use lingua::{Language as Lingua, LanguageDetector, LanguageDetectorBuilder};
use ns_language_classifier_chat::{self as chat, Prediction, Vote};
use ns_languages::Language;

pub struct Detector(LanguageDetector);

impl Detector {
    pub fn detect(&self, text: &str) -> Option<Language> {
        Some(language(self.0.detect_language_of(text)?))
    }

    pub fn predict_chat(&self, text: &str) -> Prediction {
        chat::predict(chat::Detector::Lingua, text, |word| {
            let ranked = self.0.compute_language_confidence_values(word);
            // Short words have few distinctive fragments. Require stronger evidence.
            let minimum = if word.chars().count() <= 3 {
                0.90
            } else {
                0.70
            };
            match ranked.first() {
                Some(&(lang, confidence)) if confidence >= minimum => {
                    Vote::Language(language(lang))
                }
                _ => Vote::Unknown,
            }
        })
    }
}

fn language(lang: Lingua) -> Language {
    match lang {
        Lingua::English => Language::English,
        Lingua::French => Language::French,
        Lingua::Persian => Language::Persian,
    }
}

impl Default for Detector {
    fn default() -> Self {
        Self(
            LanguageDetectorBuilder::from_languages(&[
                Lingua::English,
                Lingua::French,
                Lingua::Persian,
            ])
            .with_preloaded_language_models()
            .build(),
        )
    }
}

#[cfg(target_arch = "wasm32")]
mod browser {
    use super::{Detector as Model, Prediction};
    use std::sync::LazyLock;
    use tsify::{Ts, Tsify};
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub struct LinguaClassifier(&'static Model);

    #[wasm_bindgen]
    impl LinguaClassifier {
        #[wasm_bindgen(constructor)]
        pub fn new() -> Self {
            static MODEL: LazyLock<Model> = LazyLock::new(Model::default);
            Self(&MODEL)
        }

        pub fn predict(&self, text: &str) -> Result<Ts<Prediction>, JsError> {
            Ok(self.0.predict_chat(text).into_ts()?)
        }

        pub fn detect(&self, text: &str) -> Option<String> {
            self.0.detect(text).map(|lang| lang.code().into())
        }
    }
}
