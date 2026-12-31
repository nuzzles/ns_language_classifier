//! Train the n-gram model independently of the classifier that consumes it.
use ns_languages::features::{grams, tokens};
use ns_languages::{CONTRAST, LANGUAGES, ROMANIZED_PERSIAN, UNSUPPORTED_WORDS};
use ns_ngram_weights::{FORMAT, Weights};
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::{fs, io};

pub const WEIGHTS: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../crates/ns_language_classifier_n_gram/ngram.bin"
);

fn word_list(data: &str) -> Vec<String> {
    tokens(data).collect::<BTreeSet<_>>().into_iter().collect()
}

/// Count each fragment in the distinct words of each language. At prediction
/// time, a fragment's vote is split in proportion to these counts.
pub fn train() -> Weights {
    let mut vocabulary = BTreeMap::new();
    let mut counts = BTreeMap::new();
    for (i, language) in LANGUAGES.iter().enumerate() {
        // A word in both the chat and general lists should only count once.
        for word in word_list(language.training_data()) {
            grams(&word, |key, _| {
                counts.entry(key).or_insert([0u32; LANGUAGES.len()])[i] += 1;
            });
            vocabulary.entry(word).or_insert([false; LANGUAGES.len()])[i] = true;
        }
    }

    // Keep the keys in order so the classifier can search the file directly.
    Weights {
        format: FORMAT,
        context: ns_languages::CONTEXT.to_vec(),
        vocabulary: vocabulary.into_iter().collect(),
        counts: counts.into_iter().collect(),
        unsupported: tokens(UNSUPPORTED_WORDS)
            .chain(CONTRAST.lines().map(str::to_owned))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect(),
        romanized: word_list(ROMANIZED_PERSIAN),
    }
}

/// Leave the file untouched when the model is identical so Cargo can reuse it.
pub fn write_weights(path: &Path) -> io::Result<()> {
    let weights = train().encode().map_err(io::Error::other)?;
    if fs::read(path).as_deref().ok() != Some(weights.as_slice()) {
        fs::write(path, weights)?;
    }
    Ok(())
}
