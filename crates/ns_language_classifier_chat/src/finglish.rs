//! Persian written in Latin letters. A transliteration can block a message
//! outright, so only reviewed spellings can establish the language alone.
use ns_languages::FINGLISH_STANDALONE;

// Keep scoring shared words normally unless the whole message fits Finglish.
const SHARED: &[&str] = &[
    "man", "to", "in", "are", "be", "ba", "ro", "ke", "az", "ch", "dg", "brim", "haji",
];
// Names, greetings and common borrowings need a more specific dictionary
// hint. Otherwise even "salam man" and "salam dost" would block other learners.
const WEAK: &[&str] = &[
    "salam", "salaam", "salaaam", "slm", "dost", "jan", "ali", "alan", "ann", "tim", "ham", "dare",
    "baba", "na", "dam", "del", "che", "chi", "bash", "sham", "tar",
    // Kir is also a French drink and Kos a place. A nearby preposition
    // or repeated spelling doesn't make these Persian.
    "kir", "kiri", "kire", "kirm", "kos", "koss", "kose", "goh", "koon", "koun", "kuni", "ksm",
    "kst", "krm", "shin", "sag", "khar", "jende", "jande",
];

#[derive(Default)]
pub(super) struct Evidence {
    matched: usize,
    first: Option<String>,
    distinct: bool,
    contextual: bool,
    standalone: bool,
    borrowed: usize,
}

impl Evidence {
    /// Dictionary hints abstain from ordinary language voting.
    pub fn observe(&mut self, word: &str, known: &impl Fn(&str) -> bool) -> bool {
        if !word.is_ascii() {
            return false;
        }
        if matches!(word, "merci" | "bud") {
            // French "merci" and English "bud" need a strong Persian cue.
            self.borrowed += 1;
            return false;
        }
        let shared = SHARED.contains(&word);
        let spelling;
        let word = if shared || known(word) {
            word
        } else if let Some(short) = word
            .strip_suffix('i')
            .filter(|s| s.ends_with('i') && standalone(s))
        {
            // A doubled final i is common in greetings like "chetorii".
            short
        } else {
            let Some(normalized) = without_emphasis(word).filter(|s| known(s)) else {
                return false;
            };
            spelling = normalized;
            &spelling
        };

        self.matched += 1;
        let first = self.first.get_or_insert_with(|| word.to_owned());
        self.distinct |= first != word;
        if !shared {
            self.standalone |= standalone(word);
            self.contextual |= !WEAK.contains(&word);
        }
        !shared
    }

    pub fn recognized(&self, words: usize) -> bool {
        if self.standalone {
            self.matched + self.borrowed == words
        } else {
            self.matched == words && self.contextual && self.distinct
        }
    }

    pub fn has_standalone(&self) -> bool {
        self.standalone
    }
}

fn standalone(word: &str) -> bool {
    FINGLISH_STANDALONE.binary_search(&word).is_ok()
}

// Try one alternate spelling after an exact miss. Keep the long vowel in
// "khoooobi", but reduce other drawn-out sounds as in "kheyyyli".
fn without_emphasis(word: &str) -> Option<String> {
    let runs = word.as_bytes().chunk_by(|a, b| a == b);
    if !runs.clone().any(|run| run.len() >= 3) {
        return None;
    }
    let mut result = String::with_capacity(word.len());
    for run in runs {
        let keep = match run {
            [b'o', b'o', b'o', ..] => 2,
            [_, _, _, ..] => 1,
            _ => run.len(),
        };
        result.extend(run[..keep].iter().copied().map(char::from));
    }
    Some(result)
}
