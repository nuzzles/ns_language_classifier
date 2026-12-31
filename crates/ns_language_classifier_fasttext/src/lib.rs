//! Both ranking modes share the same quantized lid.176 model.
use fasttext::FastText;
use ns_languages::{LANGUAGES, Language};
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

pub fn supported(code: &str) -> Option<Language> {
    LANGUAGES.into_iter().find(|lang| lang.code() == code)
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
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
#[wasm_bindgen]
impl Detector {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: &[u8]) -> Result<Detector, JsError> {
        Detector::load(bytes).map_err(|message| JsError::new(&message))
    }

    pub fn predict(&self, text: &str, restrict: bool) -> Option<String> {
        self.detect(text, restrict)
    }
}
