use ns_language_classifier_chat::{Label, Vote, predict};
use ns_languages::{LANGUAGES, Language::*, UNSUPPORTED_WORDS, features::tokens};
use std::collections::BTreeSet;

fn vote(word: &str) -> Vote {
    match word {
        "ready" => Vote::Language(English),
        "bonjour" | "la" => Vote::Language(French),
        "خوبی" => Vote::Language(Persian),
        _ => Vote::Unknown,
    }
}

#[test]
fn all_chat_labels_are_reachable() {
    use Label::*;
    for (message, expected) in [
        ("gg ready", Language(English)),
        ("BONJOUR @ready", Language(French)),
        ("خُوبي", Language(Persian)),
        ("Bonjour ready", Mixed),
        ("ok", Ambiguous),
        ("@ready 123 😂 https://example.org", NonLinguistic),
        ("GG wp!", Shorthand),
        ("salam khoobi", PossibleTransliteration),
        ("la 你好", Unsupported),
        ("unrecognized", Unknown),
    ] {
        assert_eq!(predict(message, vote).label, expected, "{message}");
    }
}

#[test]
fn only_eligible_words_count_towards_coverage() {
    let result = predict("ready gg ok unsure @player", vote);
    assert_eq!(result.words, 4);
    assert_eq!(result.votes, [1, 0, 0]);
    assert_eq!(result.label, Label::Language(English));
    assert_eq!(predict("ready unsure unsure", vote).label, Label::Ambiguous);
    let mixed = predict("ready خوبی bonjour bonjour", vote);
    assert_eq!(mixed.votes, [1, 2, 1]);
    assert_eq!(mixed.label, Label::Mixed);
}

#[test]
fn hints_override_forced_language_guesses() {
    let forced = |_: &str| Vote::Language(English);
    assert_eq!(predict("hola amigo", forced).label, Label::Unsupported);
    assert_eq!(predict("ready hola", forced).label, Label::Mixed);
    assert_eq!(predict("salam", forced).label, Label::Ambiguous);
    assert_eq!(predict("zqxwvv", forced).label, Label::Unknown);
}

#[test]
fn unsupported_words_in_supported_vocabularies_are_neutral() {
    // Keep the small runtime exception list in sync without bundling every
    // training word in each WASM module.
    let supported: BTreeSet<_> = LANGUAGES
        .iter()
        .flat_map(|lang| tokens(lang.training_data()))
        .collect();
    for word in tokens(UNSUPPORTED_WORDS) {
        let expected = if supported.contains(&word) {
            Label::Ambiguous
        } else {
            Label::Unsupported
        };
        assert_eq!(predict(&word, vote).label, expected, "{word}");
    }
}
