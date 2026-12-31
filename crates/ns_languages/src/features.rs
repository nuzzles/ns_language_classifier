//! Shared by the trainer and runtime scoring.
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

// Ignore links and mentions. Normalize accents and equivalent Persian letters
// the same way when training the model and reading a message.
pub fn tokens(input: &str) -> impl Iterator<Item = String> + '_ {
    input
        .split_whitespace()
        .filter(|part| {
            // Chat often wraps links and handles in brackets, quotes or emoji.
            let start = part.trim_start_matches(|c: char| !c.is_alphanumeric() && c != '@');
            !start.starts_with('@')
                && !["https://", "http://", "www."].iter().any(|prefix| {
                    start
                        .get(..prefix.len())
                        .is_some_and(|s| s.eq_ignore_ascii_case(prefix))
                })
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

// Slide a window across the word. For "hi", the markers make "^h" and
// "i$" distinct from "hi" in the middle. Pad shorter keys with zeroes.
pub fn grams(word: &str, mut visit: impl FnMut([char; 4], usize)) {
    let mut window = ['\0'; 4];
    for (i, c) in std::iter::once('^')
        .chain(word.chars())
        .chain(['$'])
        .enumerate()
    {
        window.rotate_left(1);
        window[3] = c;
        for n in 2..=4.min(i + 1) {
            let mut key = ['\0'; 4];
            key[..n].copy_from_slice(&window[4 - n..]);
            visit(key, n);
        }
    }
}
