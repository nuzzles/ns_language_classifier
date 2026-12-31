//! Lingua bundles the three language models into the binary.
use lingua::{Language as Lingua, LanguageDetector, LanguageDetectorBuilder};
use ns_languages::Language;
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub struct Detector(LanguageDetector);

impl Detector {
    pub fn detect(&self, text: &str) -> Option<Language> {
        Some(match self.0.detect_language_of(text)? {
            Lingua::English => Language::English,
            Lingua::French => Language::French,
            Lingua::Persian => Language::Persian,
        })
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

    pub fn predict(&self, text: &str) -> Option<String> {
        self.detect(text).map(|lang| lang.code().into())
    }
}
