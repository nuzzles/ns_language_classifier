//! Classify short chat messages by combining word votes with chat-specific rules.
mod models;

pub use models::{Label, Model, Prediction, Trigram};
use ns_languages::{LANGUAGES, NEUTRAL, SHORTHAND};
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};
use unicode_script::{Script, UnicodeScript};

// Ignore links and mentions. Normalize accents and equivalent Persian letters
// the same way when training the model and reading a message.
fn tokens(input: &str) -> impl Iterator<Item = String> + '_ {
    input
        .split_whitespace()
        .filter(|part| {
            !["https://", "http://", "www.", "@"]
                .iter()
                .any(|prefix| part.starts_with(prefix))
        })
        .flat_map(|part| {
            part.split(|c: char| !c.is_alphabetic() && !is_combining_mark(c) && c != '\u{200c}')
        })
        .map(|word| {
            word.nfc()
                .flat_map(char::to_lowercase)
                .filter(|&c| c.is_alphabetic() && !is_combining_mark(c))
                .map(|c| match c {
                    'ي' => 'ی',
                    'ك' => 'ک',
                    _ => c,
                })
                .collect::<String>()
        })
        .filter(|word| !word.is_empty())
}

impl Model {
    /// A word can vote for one language or abstain. Handle ambiguous text
    /// separately from messages with evidence for multiple languages.
    pub fn predict(&self, text: &str) -> Prediction {
        let mut votes = [0; LANGUAGES.len()];
        let mut words = 0;
        let mut shorthand = 0;
        let mut neutral = 0;
        let mut other = 0;
        let mut romanized = 0;
        let mut has_long_vote = false;
        for word in tokens(text) {
            words += 1;
            let w = word.as_str();
            if SHORTHAND.contains(&w) {
                shorthand += 1;
                continue;
            }
            let length = w.chars().count();
            let is_romanized = self.romanized.contains(w);
            if is_romanized {
                romanized += 1;
            }
            if NEUTRAL.contains(&w) || length == 1 && w.chars().all(|c| c.script() == Script::Latin)
            {
                neutral += 1;
            } else if self.unsupported.contains(w)
                || w.chars().any(|c| {
                    !matches!(
                        c.script(),
                        Script::Latin | Script::Arabic | Script::Common | Script::Inherited
                    )
                })
            {
                other += 1;
            } else if let Some(lang) = self.vote(w) {
                votes[lang] += 1;
                has_long_vote |= length > 2;
            } else if self.knows(w) || is_romanized || length <= 3 {
                neutral += 1;
            }
        }

        // A single language needs votes from at least half the words left
        // after ignoring shorthand and neutral words.
        let hits = votes.iter().sum::<usize>();
        let eligible = words - neutral - shorthand;
        let label = if words == 0 {
            Label::NonLinguistic
        } else if shorthand == words {
            Label::Shorthand
        } else if romanized >= 2 && romanized * 2 > words {
            Label::PossibleTransliteration
        } else if other > 0 && !has_long_vote {
            // A short overlap such as French "la" in Spanish is not code-switching.
            Label::Unsupported
        } else if votes.iter().filter(|&&n| n > 0).count() > 1 || other > 0 {
            Label::Mixed
        } else if hits > 0 && hits * 2 >= eligible {
            Label::Language(LANGUAGES[votes.iter().position(|&v| v > 0).unwrap()])
        } else if neutral + shorthand == words || hits > 0 {
            Label::Ambiguous
        } else {
            Label::Unknown
        };
        Prediction {
            label,
            votes,
            words,
        }
    }
}
