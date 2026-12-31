//! A three-language linear model. Only the trainer needs Burn.
use ns_languages::{
    LANGUAGES, Language,
    features::{grams, tokens},
};

pub const BUCKETS: usize = 8192;
pub const CLASSES: usize = LANGUAGES.len();
// Bump for changes to hashing, dimensions, numeric format or language order.
const MAGIC: &[u8; 8] = b"NSLIN001";

/// Feature hashing bounds the table size. Different grams can share a row.
/// Use a fixed hash so training and prediction agree on every platform.
pub fn features(text: &str) -> impl Iterator<Item = usize> + '_ {
    tokens(text).flat_map(|word| {
        let mut rows = Vec::new();
        grams(&word, |key, n| {
            let hash = key[..n].iter().fold(2166136261_u32, |hash, &c| {
                (hash ^ c as u32).wrapping_mul(16777619)
            });
            rows.push(hash as usize % BUCKETS);
        });
        rows
    })
}

pub struct LinearModel(Vec<f32>);

impl LinearModel {
    pub fn new(weights: Vec<f32>) -> Result<Self, &'static str> {
        if weights.len() != BUCKETS * CLASSES || !weights.iter().all(|x| x.is_finite()) {
            return Err("invalid linear weights");
        }
        Ok(Self(weights))
    }

    pub fn encode(&self) -> Vec<u8> {
        let mut bytes = MAGIC.to_vec();
        bytes.extend(self.0.iter().flat_map(|x| x.to_le_bytes()));
        bytes
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, &'static str> {
        let data = bytes
            .strip_prefix(MAGIC)
            .ok_or("unknown linear model format")?;
        if data.len() != BUCKETS * CLASSES * 4 {
            return Err("invalid linear model size");
        }
        Self::new(
            data.as_chunks::<4>()
                .0
                .iter()
                .copied()
                .map(f32::from_le_bytes)
                .collect(),
        )
    }

    /// Adding one row per occurrence computes the same scores as multiplying
    /// a dense vector of fragment counts by the learned matrix.
    pub fn predict(&self, text: &str) -> Option<Language> {
        let mut scores = [0.0; CLASSES];
        for row in features(text) {
            for (i, score) in scores.iter_mut().enumerate() {
                *score += self.0[row * CLASSES + i];
            }
        }
        let best = (0..CLASSES).find(|&i| (0..CLASSES).all(|j| i == j || scores[i] > scores[j]))?;
        Some(LANGUAGES[best])
    }
}

#[cfg(target_arch = "wasm32")]
mod browser {
    use super::*;
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub struct Detector(LinearModel);

    #[wasm_bindgen]
    impl Detector {
        #[wasm_bindgen(constructor)]
        pub fn new(bytes: &[u8]) -> Result<Detector, JsError> {
            LinearModel::decode(bytes)
                .map(Detector)
                .map_err(JsError::new)
        }

        pub fn predict(&self, text: &str) -> Option<String> {
            self.0.predict(text).map(|lang| lang.code().into())
        }
    }
}
