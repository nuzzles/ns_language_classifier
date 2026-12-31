//! Train on the build machine. The CLI and WASM read the same sorted tables.
#[path = "src/features.rs"]
mod features;

use features::{grams, tokens};
use ns_languages::{LANGUAGES, ROMANIZED_PERSIAN, UNSUPPORTED_WORDS};
use std::collections::{BTreeMap, BTreeSet};
use std::{env, fs, path::PathBuf};

fn word_list(data: &str) -> Vec<String> {
    tokens(data).collect::<BTreeSet<_>>().into_iter().collect()
}

fn main() {
    println!("cargo:rerun-if-changed=src/features.rs");
    println!("cargo:rerun-if-changed=../ns_languages/data");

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

    // BTreeMap iteration keeps the keys sorted for binary search at runtime.
    let model = format!(
        "Model {{
            vocabulary: &{:?},
            counts: &{:?},
            unsupported: &{:?},
            romanized: &{:?},
        }}",
        vocabulary.into_iter().collect::<Vec<_>>(),
        counts.into_iter().collect::<Vec<_>>(),
        word_list(UNSUPPORTED_WORDS),
        word_list(ROMANIZED_PERSIAN),
    );
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    fs::write(out.join("model.rs"), model).unwrap();
}
