//! A three-language linear model. Only the trainer needs Burn.
use ns_language_classifier_chat::{self as chat, Prediction, Vote};
use ns_languages::{
    LANGUAGES, Language,
    features::{grams, tokens},
};

const GRAM_BUCKETS: usize = 131_072;
const WORD_BUCKETS: usize = 131_072;
pub const BUCKETS: usize = GRAM_BUCKETS + WORD_BUCKETS;
pub const CLASSES: usize = LANGUAGES.len();
// Bump for changes to hashing, dimensions, numeric format or language order.
const MAGIC: &[u8; 8] = b"NSLIN004";

fn hash(chars: impl Iterator<Item = char>) -> usize {
    chars.fold(2166136261_u32, |hash, c| {
        (hash ^ c as u32).wrapping_mul(16777619)
    }) as usize
}

/// Feature hashing bounds the table size. Different grams can share a row.
/// Use a fixed hash so training and prediction agree on every platform.
pub fn features(text: &str) -> impl Iterator<Item = usize> + '_ {
    tokens(text).flat_map(|word| {
        // A word is strong evidence, particularly when it has few fragments
        // (e.g. "je"). Give it the weight of six grams in its own hash space.
        let mut rows = vec![GRAM_BUCKETS + hash(word.chars()) % WORD_BUCKETS; 6];
        grams(&word, |key, n| {
            rows.push(hash(key[..n].iter().copied()) % GRAM_BUCKETS);
        });
        rows
    })
}

pub struct LinearModel {
    weights: Vec<f32>,
    context: chat::ContextModel,
}

impl LinearModel {
    #[cfg(not(target_arch = "wasm32"))]
    pub fn new(weights: Vec<f32>) -> Result<Self, &'static str> {
        if weights.len() != BUCKETS * CLASSES || !weights.iter().all(|x| x.is_finite()) {
            return Err("invalid linear weights");
        }
        Ok(Self {
            weights,
            context: chat::ContextModel::decode(ns_languages::CONTEXT)?,
        })
    }

    pub fn encode(&self) -> Vec<u8> {
        // A single scale preserves the sign and relative size of the learned
        // coefficients. Unused rows stay exactly zero, which also compresses well.
        let peak = self.weights.iter().map(|x| x.abs()).fold(0.0, f32::max);
        let scale = if peak == 0.0 { 1.0 } else { peak };
        let mut bytes = Vec::with_capacity(MAGIC.len() + 4 + self.weights.len());
        bytes.extend_from_slice(MAGIC);
        bytes.extend_from_slice(&scale.to_le_bytes());
        bytes.extend(
            self.weights
                .iter()
                .map(|x| (x / scale * 127.0).round() as i8 as u8),
        );
        self.context.encode(&mut bytes);
        bytes
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, &'static str> {
        let data = bytes
            .strip_prefix(MAGIC)
            .ok_or("unknown linear model format")?;
        let (data, context) = data
            .split_at_checked(BUCKETS * CLASSES + 4)
            .ok_or("invalid linear model size")?;
        let (header, quantized) = data.split_first_chunk::<4>().unwrap();
        let scale = f32::from_le_bytes(*header);
        if !scale.is_finite() || scale <= 0.0 || quantized.contains(&128) {
            return Err("invalid linear model scale or coefficient");
        }
        Ok(Self {
            context: chat::ContextModel::decode(context)?,
            weights: quantized
                .iter()
                .map(|&q| (q as i8 as f32 / 127.0) * scale)
                .collect(),
        })
    }

    /// Adding one row per occurrence computes the same scores as multiplying
    /// a dense vector of fragment counts by the learned matrix.
    fn scores(&self, text: &str) -> [f32; CLASSES] {
        let mut scores = [0.0; CLASSES];
        for row in features(text) {
            for (i, score) in scores.iter_mut().enumerate() {
                *score += self.weights[row * CLASSES + i];
            }
        }
        scores
    }

    pub fn predict(&self, text: &str) -> Option<Language> {
        let scores = self.scores(text);
        let best = (0..CLASSES).find(|&i| (0..CLASSES).all(|j| i == j || scores[i] > scores[j]))?;
        Some(LANGUAGES[best])
    }

    pub fn predict_chat(&self, text: &str) -> Prediction {
        chat::predict_with_context(chat::Detector::Linear, text, Some(&self.context), |word| {
            let scores = self.scores(word);
            // A one-point logit lead means about 2.7 times the runner-up's odds.
            let margin = if word.chars().count() <= 3 { 2.0 } else { 1.0 };
            (0..CLASSES)
                .find(|&i| (0..CLASSES).all(|j| i == j || scores[i] - scores[j] >= margin))
                .map_or(Vote::Unknown, |i| Vote::Language(LANGUAGES[i]))
        })
    }
}

#[cfg(target_arch = "wasm32")]
mod browser {
    use super::*;
    use std::sync::OnceLock;
    use tsify::{Ts, Tsify};
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub struct NetspeakClassifierLinear(&'static LinearModel);

    #[wasm_bindgen]
    impl NetspeakClassifierLinear {
        #[wasm_bindgen(constructor)]
        pub fn new(weights: &[u8]) -> Result<Self, JsError> {
            static MODEL: OnceLock<LinearModel> = OnceLock::new();
            chat::wasm::init_once(&MODEL, || LinearModel::decode(weights)).map(Self)
        }

        pub fn predict(&self, text: &str) -> Result<Ts<Prediction>, JsError> {
            Ok(self.0.predict_chat(text).into_ts()?)
        }

        pub fn detect(&self, text: &str) -> Option<String> {
            self.0.predict(text).map(|lang| lang.code().into())
        }
    }
}
