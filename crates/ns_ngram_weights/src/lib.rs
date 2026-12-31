//! Binary format shared by the trainer and the classifier. Keeping it separate
//! lets the trainer build even when the model file is missing.
use ns_languages::LANGUAGES;
use rkyv::{Archive, Serialize, rancor::Error, util::AlignedVec};

/// Bump when the table layout or the order of language columns changes.
pub const FORMAT: [u8; 8] = *b"NSGRAM02";

/// The four lookup tables are sorted by key. The context model carries its own header.
#[derive(Archive, Serialize)]
pub struct Weights {
    pub format: [u8; 8],
    pub vocabulary: Vec<(String, [bool; LANGUAGES.len()])>,
    pub counts: Vec<([char; 4], [u32; LANGUAGES.len()])>,
    pub unsupported: Vec<String>,
    pub romanized: Vec<String>,
    pub context: Vec<u8>,
}

impl Weights {
    pub fn encode(&self) -> Result<AlignedVec, Error> {
        rkyv::to_bytes(self)
    }
}

impl ArchivedWeights {
    /// Check the archive once, then borrow its tables in place.
    pub fn read(bytes: &[u8]) -> Result<&Self, &'static str> {
        let weights = rkyv::access::<Self, Error>(bytes).map_err(|_| "Invalid n-gram weights")?;
        if weights.format != FORMAT {
            return Err("Incompatible n-gram weights");
        }
        Ok(weights)
    }

    pub fn counts_for(&self, key: [char; 4]) -> Option<[u32; LANGUAGES.len()]> {
        self.counts
            .binary_search_by_key(&key, |row| row.0.map(|c| c.to_native()))
            .ok()
            .map(|i| self.counts[i].1.map(|count| count.to_native()))
    }

    pub fn languages_for(&self, word: &str) -> Option<[bool; LANGUAGES.len()]> {
        self.vocabulary
            .binary_search_by(|row| row.0.as_str().cmp(word))
            .ok()
            .map(|i| self.vocabulary[i].1)
    }

    pub fn is_unsupported(&self, word: &str) -> bool {
        self.unsupported
            .binary_search_by(|entry| entry.as_str().cmp(word))
            .is_ok()
    }

    pub fn is_romanized(&self, word: &str) -> bool {
        self.romanized
            .binary_search_by(|entry| entry.as_str().cmp(word))
            .is_ok()
    }
}
