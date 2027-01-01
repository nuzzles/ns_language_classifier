use ns_language_classifier_chat::{
    AmbiguousReason, Detector, Label, Prediction, UnintelligibleReason, UnknownReason, Vote,
};
use ns_languages::{LANGUAGES, Language::*, UNSUPPORTED_WORDS, features::tokens};
use std::collections::BTreeSet;

fn predict(text: &str, score: impl Fn(&str) -> Vote) -> Prediction {
    ns_language_classifier_chat::predict(Detector::Linear, text, score)
}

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
        ("Bonjour ready", Ambiguous(AmbiguousReason::MixedText)),
        ("ok", Ambiguous(AmbiguousReason::AmbiguousText)),
        (
            "@ready 123 😂 https://example.org",
            Unintelligible(UnintelligibleReason::NonLinguistic),
        ),
        ("GG wp!", Unintelligible(UnintelligibleReason::Shorthand)),
        ("salam khoobi", Transliteration(Persian)),
        ("la 你好", Unknown(UnknownReason::UnsupportedLanguage)),
        ("unrecognized", Unknown(UnknownReason::UnknownLanguage)),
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
    assert_eq!(
        predict("ready unsure unsure", vote).label,
        Label::Ambiguous(AmbiguousReason::AmbiguousText)
    );
    let mixed = predict("ready خوبی bonjour bonjour", vote);
    assert_eq!(mixed.votes, [1, 2, 1]);
    assert_eq!(mixed.label, Label::Ambiguous(AmbiguousReason::MixedText));
}

#[test]
fn hints_override_forced_language_guesses() {
    let forced = |_: &str| Vote::Language(English);
    assert_eq!(
        predict("hola amigo", forced).label,
        Label::Unknown(UnknownReason::UnsupportedLanguage)
    );
    assert_eq!(
        predict("ready hola", forced).label,
        Label::Ambiguous(AmbiguousReason::MixedText)
    );
    assert_eq!(
        predict("salam", forced).label,
        Label::Ambiguous(AmbiguousReason::AmbiguousText)
    );
    assert_eq!(
        predict("zqxwvv", forced).label,
        Label::Unknown(UnknownReason::UnknownLanguage)
    );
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
            Label::Ambiguous(AmbiguousReason::AmbiguousText)
        } else {
            Label::Unknown(UnknownReason::UnsupportedLanguage)
        };
        assert_eq!(predict(&word, vote).label, expected, "{word}");
    }
}

#[test]
fn chat_spelling_and_romanized_context() {
    use Label::*;
    assert_eq!(predict("readyyyyy", vote).label, Language(English));
    assert_eq!(predict("خوبیییی", vote).label, Language(Persian));
    assert_eq!(predict("man miam", vote).label, Transliteration(Persian));
    assert_ne!(predict("are we in", vote).label, Transliteration(Persian));
    assert_eq!(
        predict("ggs tysm", vote).label,
        Unintelligible(UnintelligibleReason::Shorthand)
    );
}

#[test]
fn generated_words_are_ready_for_binary_search() {
    use ns_languages::{CONTRAST, OVERLAP, SHARED_TERMS};
    for list in [CONTRAST, OVERLAP, SHARED_TERMS] {
        let words: Vec<_> = list.lines().collect();
        assert!(!words.is_empty());
        assert!(words.windows(2).all(|w| w[0] < w[1]));
        assert!(tokens(list).eq(words));
    }

    let supported: BTreeSet<_> = LANGUAGES
        .iter()
        .flat_map(|lang| tokens(lang.training_data()))
        .collect();
    for word in CONTRAST.lines() {
        assert!(!supported.contains(word), "{word}");
    }
}

#[test]
fn context_separates_shared_words_from_language_switches() {
    let forced = |_: &str| Vote::Language(English);
    assert_eq!(
        predict("wer will mitkommen", forced).label,
        Label::Unknown(UnknownReason::UnsupportedLanguage)
    );
    assert_eq!(
        predict("ready hola", forced).label,
        Label::Ambiguous(AmbiguousReason::MixedText)
    );
    assert_eq!(
        predict("qwertyui", forced).label,
        Label::Unknown(UnknownReason::UnknownLanguage)
    );
    assert_eq!(
        predict("doostan khoobin", forced).label,
        Label::Transliteration(Persian)
    );
}

#[test]
fn shared_terms_leave_the_vote_to_the_rest_of_the_message() {
    let score = |word: &str| match word {
        "volume" => Vote::Language(English),
        "monte" => Vote::Language(French),
        _ => Vote::Unknown,
    };
    assert_eq!(
        predict("volume", score).label,
        Label::Ambiguous(AmbiguousReason::AmbiguousText)
    );
    assert_eq!(
        predict("monte le volume", score).label,
        Label::Language(French)
    );
}

#[test]
fn only_a_known_mismatch_blocks_chat() {
    use Decision::*;
    use ns_language_classifier_chat::Decision;
    for target in LANGUAGES {
        let transliteration = predict("salam khoobi", vote);
        assert_eq!(
            transliteration.decision(target),
            if target == Persian { Allow } else { Block }
        );
        for message in ["😂", "gg wp", "mdr", "tkt 😎"] {
            assert_eq!(predict(message, vote).decision(target), Allow);
        }
        for message in ["ready bonjour", "ok", "你好", "zqxwvv"] {
            assert_eq!(predict(message, vote).decision(target), Review);
        }
    }
}

#[test]
fn confidence_can_defer_each_action_without_changing_the_label() {
    use ns_language_classifier_chat::{Calibration, Decision::*};
    let mut prediction = predict("bonjour", vote);
    assert_eq!(prediction.evidence_bin(), Some(5));
    assert_eq!(prediction.decision(French), Allow);
    assert_eq!(prediction.decision(English), Block);
    let score = Calibration {
        confidence: 9800,
        samples: 150,
        allow: Some(9800),
        block: Some(9900),
    };
    prediction.calibration = Some(score);
    assert_eq!(prediction.decision(French), Allow);
    assert_eq!(prediction.decision(English), Review);
    prediction.calibration = Some(Calibration {
        confidence: 9900,
        allow: None,
        ..score
    });
    assert_eq!(prediction.decision(French), Review);
    assert_eq!(prediction.decision(English), Block);
    assert_eq!(prediction.label, Label::Language(French));
    prediction.calibration = None;
    assert_eq!(prediction.decision(French), Review);
    assert_eq!(prediction.decision(English), Review);
}

#[test]
fn dominant_language_tolerates_only_weak_minority_evidence() {
    let mixed = Label::Ambiguous(AmbiguousReason::MixedText);
    let classify =
        |last: &str| predict(&format!("ready ready ready ready ready ready {last}"), vote).label;
    assert_eq!(classify("la"), Label::Language(English));
    assert_eq!(classify("la la"), mixed);
    assert_eq!(classify("bonjour"), mixed);
    assert_eq!(classify("خوبی"), mixed);
    assert_eq!(classify("你好"), mixed);
}
