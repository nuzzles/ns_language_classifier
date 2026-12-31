//! Lingua bundles the three language models into the binary.
use lingua::{Language as Lingua, LanguageDetector, LanguageDetectorBuilder};
use ns_language_classifier_chat::{self as chat, Prediction, Vote};
use ns_languages::Language;
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub struct Detector(LanguageDetector);

impl Detector {
    pub fn detect(&self, text: &str) -> Option<Language> {
        Some(language(self.0.detect_language_of(text)?))
    }

    pub fn predict_chat(&self, text: &str) -> Prediction {
        chat::predict(text, |word| {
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
#[wasm_bindgen]
impl Detector {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Detector {
        Self::default()
    }

    #[wasm_bindgen(js_name = predict_chat)]
    pub fn chat_json(&self, text: &str) -> String {
        self.predict_chat(text).json()
    }

    pub fn predict(&self, text: &str) -> Option<String> {
        self.detect(text).map(|lang| lang.code().into())
    }
}
