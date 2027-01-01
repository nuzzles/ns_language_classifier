//! Verify a candidate language using phrases and competing spellings.
//! The first three columns are English, French and Persian. The rest only
//! provide competing scores, never a new language for a player to be learning.
use ns_languages::{LANGUAGES, Language};

const COLUMNS: usize = 11;
const ROW: usize = 12 + COLUMNS;

/// Companion data in the Netspeak weights. Validate the packed rows
/// once, then binary search without allocating strings for every dictionary key.
pub struct ContextModel {
    grams: Vec<[u8; ROW]>,
    vocabulary: String,
    entries: Vec<(usize, usize)>,
}

impl ContextModel {
    pub fn decode(bytes: &[u8]) -> Result<Self, &'static str> {
        const INVALID: &str = "invalid context model";
        let (length, data) = bytes
            .strip_prefix(b"NSCTX002")
            .and_then(|b| b.split_first_chunk::<4>())
            .ok_or(INVALID)?;
        let (grams, words) = data
            .split_at_checked(u32::from_le_bytes(*length) as usize)
            .ok_or(INVALID)?;
        let (grams, rest) = grams.as_chunks::<ROW>();
        if !rest.is_empty()
            || grams.is_empty()
            || !grams.windows(2).all(|w| w[0][..12] < w[1][..12])
        {
            return Err(INVALID);
        }
        let vocabulary = std::str::from_utf8(words).map_err(|_| INVALID)?;
        let mut entries = Vec::new();
        let mut start = 0;
        let mut prev = "";
        for line in vocabulary.split_inclusive('\n') {
            let (word, tag) = line.split_once('\t').ok_or(INVALID)?;
            if word <= prev
                || !matches!(
                    tag.as_bytes(),
                    [b'0'..=b'2', b'0'..=b'2', b'0'..=b'3', b'\n']
                )
            {
                return Err(INVALID);
            }
            prev = word;
            entries.push((start, start + word.len()));
            start += line.len();
        }
        if vocabulary.is_empty() {
            return Err(INVALID);
        }
        Ok(Self {
            grams: grams.to_vec(),
            vocabulary: vocabulary.to_owned(),
            entries,
        })
    }

    pub fn encode(&self, output: &mut Vec<u8>) {
        output.extend_from_slice(b"NSCTX002");
        output.extend_from_slice(&((self.grams.len() * ROW) as u32).to_le_bytes());
        output.extend_from_slice(self.grams.as_flattened());
        output.extend_from_slice(self.vocabulary.as_bytes());
    }

    // Add each cue once, returning the English/French switch flags for
    // this particular word. A switch flag alone adds no language evidence.
    fn lookup(
        &self,
        key: &str,
        matched: &mut Vec<usize>,
        scores: &mut [usize; LANGUAGES.len()],
        bonus: usize,
    ) -> u8 {
        let Ok(i) = self
            .entries
            .binary_search_by(|&(start, end)| self.vocabulary[start..end].cmp(key))
        else {
            return 0;
        };
        let end = self.entries[i].1;
        let tag = &self.vocabulary.as_bytes()[end + 1..end + 4];
        if tag[1] != b'0' && !matched.contains(&i) {
            matched.push(i);
            scores[usize::from(tag[0] - b'0')] += usize::from(tag[1] - b'0') + bonus;
        }
        tag[2] - b'0'
    }
}

#[derive(Default)]
pub(crate) struct Context {
    pub(super) seen: Vec<String>,
    previous: String,
    pair: String,
    matched: Vec<usize>,
    words: [usize; LANGUAGES.len()],
    pairs: [usize; LANGUAGES.len()],
    scores: [i32; COLUMNS],
    hits: i32,
    foreign_letters: bool,
}

impl Context {
    /// Return which languages have strong evidence for this word alone.
    /// A minority vote in one of those languages warrants a mixed hint.
    pub fn push(&mut self, model: &ContextModel, word: &str) -> [bool; LANGUAGES.len()] {
        let flags = model.lookup(word, &mut self.matched, &mut self.words, 0);
        let mut strong = [flags & 1 != 0, flags & 2 != 0, false];
        if !self.previous.is_empty() {
            self.pair.clear();
            self.pair.push_str(&self.previous);
            self.pair.push(' ');
            self.pair.push_str(word);
            model.lookup(&self.pair, &mut self.matched, &mut self.pairs, 1);
        }
        self.previous.clear();
        self.previous.push_str(word);

        // Repetition alone should never make a word look more certain.
        if self.seen.iter().any(|known| known == word) {
            return strong;
        }
        self.seen.push(word.to_owned());
        self.foreign_letters |= word.contains(['ة', 'ى', 'ے', 'ں', 'ہ', 'ھ', 'ڈ', 'ڑ', 'ٹ']);
        // Mark word boundaries just as the linear features do.
        let previous_lead = self.scores[0] - self.scores[1];
        let previous_hits = self.hits;
        let mut key = [0_u8; 12];
        for (i, c) in std::iter::once('^')
            .chain(word.chars())
            .chain(['$'])
            .enumerate()
        {
            key.copy_within(4.., 0);
            key[8..].copy_from_slice(&(c as u32).to_be_bytes());
            if i >= 2
                && let Ok(index) = model.grams.binary_search_by(|row| row[..12].cmp(&key))
            {
                self.hits += 1;
                for (sum, &score) in self.scores.iter_mut().zip(&model.grams[index][12..]) {
                    *sum += i32::from(score);
                }
            }
        }
        // An unfamiliar word may still have a distinct spelling. Require
        // at least three trigrams and a lead of 2.5 bits per trigram.
        let lead = self.scores[0] - self.scores[1] - previous_lead;
        let hits = self.hits - previous_hits;
        if hits >= 3 && lead.abs() >= 5 * hits {
            strong[usize::from(lead < 0)] = true;
        }
        strong
    }

    pub fn evidence(&self, winner: usize, votes: usize) -> Evidence {
        let score = |i: usize| self.words[i] + self.pairs[i];
        let own = score(winner);
        let mut rival = 0;
        let mut conflicting_pair = false;
        for (i, &pairs) in self.pairs.iter().enumerate() {
            if i != winner {
                rival = rival.max(score(i));
                conflicting_pair |= pairs > 0;
            }
        }
        let mixed = conflicting_pair || rival * 4 > own;
        let phrase = self.words[winner] >= 2 && own >= 3 && !mixed;
        let runner_up = self
            .scores
            .iter()
            .enumerate()
            .filter(|&(i, _)| i != winner)
            .map(|(_, &score)| score)
            .max()
            .unwrap();
        let margin = self.scores[winner] - runner_up;
        // Arabic and Urdu share many fragments with Persian. Require a
        // larger average lead there, plus an absolute lead for short text.
        let lead = if LANGUAGES[winner] == Language::Persian {
            8
        } else {
            3
        };
        let spelling = (votes >= 2 && self.seen.len() > 1
            || own >= 2
            || (own >= 1 && margin >= 4 * self.hits && self.seen.len() > 1))
            && self.hits >= 5
            && margin >= 14
            && 2 * margin >= lead * self.hits
            && (own > 0 || margin >= 3 * self.hits);
        Evidence {
            supported: own > 0,
            mixed,
            phrase,
            spelling,
            contradicted: margin < -self.hits || self.foreign_letters,
        }
    }
}

#[derive(Default)]
pub(crate) struct Evidence {
    pub supported: bool,
    pub mixed: bool,
    pub phrase: bool,
    pub spelling: bool,
    pub contradicted: bool,
}
