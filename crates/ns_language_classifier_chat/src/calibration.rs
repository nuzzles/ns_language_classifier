//! A score estimates how often this model identified the language correctly
//! on similar messages. Each detector has its own fitted table.
use crate::{Decision, Label, Prediction};
use ns_languages::{LANGUAGES, Language};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[cfg_attr(target_arch = "wasm32", derive(tsify::Tsify))]
#[cfg_attr(target_arch = "wasm32", tsify(missing_as_null))]
pub struct Calibration {
    /// Laplace-smoothed agreement in basis points (10,000 = 100%).
    pub confidence: u16,
    pub samples: usize,
    /// Cutoffs chosen on separate validation messages. None disables this action.
    pub allow: Option<u16>,
    pub block: Option<u16>,
}

#[derive(Deserialize)]
struct Profiles {
    classifier: Profile,
    linear: Profile,
    lingua: Profile,
    fasttext: Profile,
    restricted: Profile,
}

#[derive(Deserialize)]
struct Profile {
    // One table per language in LANGUAGES order. Each entry is [hits, total].
    bins: [[[usize; 2]; 6]; LANGUAGES.len()],
    allow: Option<u16>,
    block: Option<u16>,
}

static PROFILES: LazyLock<Profiles> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../calibration.json")).expect("invalid calibration tables")
});

pub enum Detector {
    Ngram,
    Linear,
    Lingua,
    FastText,
    Restricted,
}

impl crate::context::Evidence {
    /// Distinctive vocabulary or a clear spelling lead can support short
    /// messages. Otherwise, group by coverage and number of winning votes.
    pub fn bin(&self, hits: usize, words: usize, anchor: bool) -> usize {
        match hits {
            // A single recognized greeting can share most of its trigrams
            // with unrelated foreign words. Preserve the whole-word cue.
            _ if words == 1 && anchor => 5,
            _ if self.contradicted => 0,
            _ if self.spelling => 5,
            _ if hits * 2 < words => 0,
            _ if anchor || self.phrase => 5,
            0..=1 => 1,
            2 => 2,
            3..=4 => 3,
            _ => 4,
        }
    }
}

impl Prediction {
    /// Rule-based labels have no statistical language estimate.
    pub fn evidence_bin(&self) -> Option<usize> {
        matches!(self.label, Label::Language(_)).then_some(self.bin)
    }

    /// Language predictions need a validated cutoff for the proposed action.
    pub fn decision(&self, target: Language) -> Decision {
        let language = match self.label {
            Label::Language(language) | Label::Transliteration(language) => language,
            Label::Unintelligible(_) => return Decision::Allow,
            Label::Unknown(_) | Label::Ambiguous(_) => return Decision::Review,
        };
        let matches = language == target;
        if let Label::Language(_) = self.label {
            let Some(score) = self.calibration else {
                return Decision::Review;
            };
            let cutoff = if matches { score.allow } else { score.block };
            if cutoff.is_none_or(|min| score.confidence < min) {
                return Decision::Review;
            }
        }
        if matches {
            Decision::Allow
        } else {
            Decision::Block
        }
    }
}

impl Detector {
    pub(crate) fn calibration(self, language: Language, bin: usize) -> Calibration {
        let profile = match self {
            Self::Ngram => &PROFILES.classifier,
            Self::Linear => &PROFILES.linear,
            Self::Lingua => &PROFILES.lingua,
            Self::FastText => &PROFILES.fasttext,
            Self::Restricted => &PROFILES.restricted,
        };
        let i = LANGUAGES.iter().position(|&l| l == language).unwrap();
        let [hits, samples] = profile.bins[i][bin];
        Calibration {
            confidence: ((hits + 1) * 10_000 / (samples + 2)) as u16,
            samples,
            allow: profile.allow,
            block: profile.block,
        }
    }
}
