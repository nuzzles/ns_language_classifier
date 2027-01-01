//! Inputs shared by the trainer and the chat rules.
use crate::Language;
use std::sync::LazyLock;

impl Language {
    /// The trainer counts each distinct word once per language.
    pub fn training_data(self) -> &'static str {
        match self {
            Self::English => concat!(
                include_str!("../../../training-data/generated/tatoeba/en.txt"),
                "\n",
                include_str!("../../../training-data/generated/tatoeba/en-extra.txt"),
                "\n",
                include_str!("../../../training-data/generated/massive/en.txt"),
                "\n",
                include_str!("../../../training-data/curated/chat/en.txt")
            ),
            Self::French => concat!(
                include_str!("../../../training-data/generated/tatoeba/fr.txt"),
                "\n",
                include_str!("../../../training-data/generated/tatoeba/fr-extra.txt"),
                "\n",
                include_str!("../../../training-data/generated/massive/fr.txt"),
                "\n",
                include_str!("../../../training-data/curated/chat/fr.txt")
            ),
            Self::Persian => concat!(
                include_str!("../../../training-data/generated/tatoeba/fa.txt"),
                "\n",
                include_str!("../../../training-data/generated/massive/fa.txt"),
                "\n",
                include_str!("../../../training-data/curated/chat/fa.txt")
            ),
        }
    }
}

// Only trainers load the file. Browser models get these tables with the weights.
#[cfg(not(target_arch = "wasm32"))]
pub const CONTEXT: &[u8] = include_bytes!("../../../training-data/generated/context.bin");

pub const UNSUPPORTED_WORDS: &str =
    include_str!("../../../training-data/curated/rules/unsupported.txt");
pub const ROMANIZED_PERSIAN: &str = concat!(
    include_str!("../../../training-data/curated/rules/romanized-fa.txt"),
    "\n",
    include_str!("../../../training-data/generated/rules/finglish.txt")
);
pub const CONTRAST: &str = include_str!("../../../training-data/generated/rules/contrast.txt");
pub const OVERLAP: &str = include_str!("../../../training-data/generated/rules/overlap.txt");
pub const SHARED_TERMS: &str = include_str!("../../../training-data/generated/rules/shared.txt");

pub static FINGLISH_STANDALONE: LazyLock<Vec<&str>> = LazyLock::new(|| {
    include_str!("../../../training-data/curated/rules/finglish-standalone.txt")
        .lines()
        .collect()
});

pub static SHORTHAND: LazyLock<Vec<&str>> = LazyLock::new(|| {
    include_str!("../../../training-data/curated/rules/shorthand.txt")
        .lines()
        .collect()
});
pub static NEUTRAL: LazyLock<Vec<&str>> = LazyLock::new(|| {
    include_str!("../../../training-data/curated/rules/neutral.txt")
        .lines()
        .collect()
});

/// An anchor strengthens a matching vote but never casts one on its own.
pub fn distinctive_word(word: &str, language: Language) -> bool {
    static EN: LazyLock<Vec<&str>> = LazyLock::new(|| {
        include_str!("../../../training-data/curated/rules/anchors/en.txt")
            .lines()
            .collect()
    });
    static FR: LazyLock<Vec<&str>> = LazyLock::new(|| {
        include_str!("../../../training-data/curated/rules/anchors/fr.txt")
            .lines()
            .collect()
    });
    static FA: LazyLock<Vec<&str>> = LazyLock::new(|| {
        include_str!("../../../training-data/curated/rules/anchors/fa.txt")
            .lines()
            .collect()
    });
    let words = match language {
        Language::English => &EN,
        Language::French => &FR,
        Language::Persian => &FA,
    };
    words.contains(&word)
}

/// Complete messages in language order, then competing languages.
#[cfg(not(target_arch = "wasm32"))]
pub const MESSAGES: [&str; 4] = [
    concat!(
        include_str!("../../../training-data/generated/messages/en.txt"),
        "\n",
        include_str!("../../../training-data/curated/messages/en.txt")
    ),
    concat!(
        include_str!("../../../training-data/generated/messages/fr.txt"),
        "\n",
        include_str!("../../../training-data/curated/messages/fr.txt")
    ),
    concat!(
        include_str!("../../../training-data/generated/messages/fa.txt"),
        "\n",
        include_str!("../../../training-data/curated/messages/fa.txt")
    ),
    include_str!("../../../training-data/generated/messages/other.txt"),
];
