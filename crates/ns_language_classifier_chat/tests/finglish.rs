use ns_language_classifier_chat::{AmbiguousReason, Decision, Detector, Label, Vote, predict};
use ns_languages::{FINGLISH_STANDALONE, Language::*, ROMANIZED_PERSIAN, features::tokens};
use std::collections::BTreeSet;

#[test]
fn standalone_spellings_exist_in_the_dictionary() {
    let hints: BTreeSet<_> = tokens(ROMANIZED_PERSIAN).collect();
    assert!(FINGLISH_STANDALONE.windows(2).all(|w| w[0] < w[1]));
    for &word in FINGLISH_STANDALONE.iter() {
        assert!(hints.contains(word), "{word}");
        let result = predict(Detector::Linear, word, |_| Vote::Unknown);
        assert_eq!(result.label, Label::Transliteration(Persian), "{word}");
    }
}

#[test]
fn slang_can_be_recognized_despite_a_forced_language_guess() {
    for text in [
        "chetori",
        "chetorii?",
        "khoooobiiii",
        "damet garm",
        "DMT grm!",
        "ch khbr",
        "bzn berim",
        "slm khobi gg wp",
        "mrc dadash",
        "merci azizam",
        "gg khafan 😂",
        "kiram to koset",
        "goh nakhor",
        "khafe sho",
        "koskesh gg",
    ] {
        let result = predict(Detector::Linear, text, |_| Vote::Language(French));
        assert_eq!(result.label, Label::Transliteration(Persian), "{text}");
        assert_eq!(result.decision(Persian), Decision::Allow);
        assert_eq!(result.decision(French), Decision::Block);
    }
}

#[test]
fn repetition_and_shared_words_do_not_establish_persian() {
    for text in [
        "salam",
        "salaam salam",
        "salam man",
        "salam dost",
        "miam miam",
        "in bash",
        "are we in",
        "man to man",
        "merci",
        "merci miam",
        "dmt dmt",
        "slm gg",
        "kir",
        "kos",
        "goh",
        "kir kir",
        "to kos",
        "in kos",
        "salam kir",
        "kir royal",
        "kiram çok yüksek",
        "Stary Oskol",
    ] {
        let result = predict(Detector::Linear, text, |_| Vote::Language(English));
        assert_ne!(result.label, Label::Transliteration(Persian), "{text}");
    }
}

#[test]
fn conflicting_languages_go_to_review() {
    for text in [
        "bonjour koskesh",
        "bonjour salam chetori",
        "khoobi ready",
        "dadash 你好",
    ] {
        let result = predict(Detector::Linear, text, |_| Vote::Language(English));
        assert_eq!(
            result.label,
            Label::Ambiguous(AmbiguousReason::MixedText),
            "{text}"
        );
        assert_eq!(result.decision(Persian), Decision::Review);
        assert_eq!(result.decision(English), Decision::Review);
    }
    let persian = predict(Detector::Linear, "خوبی dadash", |_| {
        Vote::Language(Persian)
    });
    assert_eq!(persian.label, Label::Language(Persian));
}
