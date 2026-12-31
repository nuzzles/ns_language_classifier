#![cfg(not(target_arch = "wasm32"))]

use ns_language_classifier_n_gram::{
    AmbiguousReason, Label, MODEL, UnintelligibleReason, UnknownReason,
};
use ns_languages::Language::{English, French, Persian};

#[test]
fn chat_contract() {
    use Label::*;
    for (text, expected) in [
        ("Bonjour, comment ça va ?", Language(French)),
        ("Je suis très fatigue", Language(French)),
        ("Hello, how are you?", Language(English)),
        ("سلام خوبی؟", Language(Persian)),
        ("Je suis very tired", Ambiguous(AmbiguousReason::MixedText)),
        ("Hola amigo", Unknown(UnknownReason::UnsupportedLanguage)),
        ("東京", Unknown(UnknownReason::UnsupportedLanguage)),
        ("GG wp!", Unintelligible(UnintelligibleReason::Shorthand)),
        ("ok", Ambiguous(AmbiguousReason::AmbiguousText)),
        ("salam", Ambiguous(AmbiguousReason::AmbiguousText)),
        ("salam khoobi", Transliteration(Persian)),
        ("😂😂", Unintelligible(UnintelligibleReason::NonLinguistic)),
        ("12345", Unintelligible(UnintelligibleReason::NonLinguistic)),
        ("", Unintelligible(UnintelligibleReason::NonLinguistic)),
        ("zqxwvv", Unknown(UnknownReason::UnknownLanguage)),
    ] {
        assert_eq!(MODEL.predict(text).label, expected, "{text:?}");
    }
}

#[test]
fn predicts_from_grams_without_a_whole_word_match() {
    assert!(
        !French
            .training_data()
            .split_whitespace()
            .any(|word| word == "bonjou")
    );
    assert_eq!(MODEL.predict("bonjou").label, Label::Language(French));
    assert_eq!(MODEL.predict("Je suis very tired").votes, [2, 2, 0]);
}

#[test]
fn unicode_and_ignored_tokens() {
    let text = "C\u{327}A خُوبي @hello https://example.com می‌رم";
    let normalized = "ça خوبی میرم";
    assert_eq!(MODEL.predict(text).words, 3);
    assert_eq!(MODEL.predict(text).votes, MODEL.predict(normalized).votes);
    assert_eq!(MODEL.trigrams(text, 1)[0].text, "خوب");
}

#[test]
fn inspector_uses_interior_training_counts() {
    let fragments = MODEL.trigrams("Bonjour", 5);
    assert_eq!(
        fragments
            .iter()
            .map(|g| g.text.as_str())
            .collect::<Vec<_>>(),
        ["bon", "onj", "njo", "jou", "our"]
    );
    assert!(fragments[3].counts[1] > fragments[3].counts[0]);
    assert_eq!(MODEL.trigrams("سلام", 1).len(), 1);
    assert!(MODEL.trigrams("ok gg", 8).is_empty());
}

#[test]
fn short_overlap_is_insufficient_for_a_mixed_hint() {
    assert_eq!(
        MODEL.predict("Wie geht es dir?").label,
        Label::Unknown(UnknownReason::UnsupportedLanguage)
    );
    assert_eq!(
        MODEL.predict("Hello こんにちは").label,
        Label::Ambiguous(AmbiguousReason::MixedText)
    );
    assert_eq!(
        MODEL.predict("gg hello @user").label,
        Label::Language(English)
    );
}

#[test]
fn shared_words_defer_to_the_rest_of_the_message() {
    for (text, expected) in [
        ("Ce sera parfait", Label::Language(French)),
        ("Ça sera bien", Label::Language(French)),
        ("Please tag me", Label::Language(English)),
        ("Empty the bin", Label::Language(English)),
        ("tag", Label::Ambiguous(AmbiguousReason::AmbiguousText)),
        ("sera", Label::Ambiguous(AmbiguousReason::AmbiguousText)),
        (
            "Buona sera",
            Label::Unknown(UnknownReason::UnsupportedLanguage),
        ),
        (
            "Guten Tag",
            Label::Unknown(UnknownReason::UnsupportedLanguage),
        ),
        ("Hello hola", Label::Ambiguous(AmbiguousReason::MixedText)),
    ] {
        assert_eq!(MODEL.predict(text).label, expected, "{text:?}");
    }
}

#[test]
fn wrapped_links_and_handles_contribute_no_words_or_trigrams() {
    for token in [
        "HTTPS://example.com",
        "(https://example.com)",
        "<HtTp://example.org/bonjour>",
        "“WWW.example.net”",
        "(@hello)",
        "👋@hello",
    ] {
        assert_eq!(
            MODEL.predict(token).label,
            Label::Unintelligible(UnintelligibleReason::NonLinguistic),
            "{token}"
        );
        assert!(MODEL.trigrams(token, 16).is_empty());
        let result = MODEL.predict(&format!("Bonjour {token}"));
        assert_eq!(result.label, Label::Language(French), "{token}");
        assert_eq!(result.words, 1);
    }
}

#[test]
fn chat_slang_and_abbreviations() {
    use ns_language_classifier_n_gram::Decision;
    for text in [
        "wesh",
        "cimer frérot",
        "slt tqt 😂",
        "mdrrr",
        "gg bien joué",
    ] {
        assert_eq!(
            MODEL.predict(text).decision(French),
            Decision::Allow,
            "{text}"
        );
    }
    // Shorthand should never override the language of the rest of the message.
    assert_eq!(
        MODEL.predict("slt hello everyone").decision(French),
        Decision::Block
    );
}

#[test]
fn multilingual_verification_preserves_recognized_chat_and_reviews_switches() {
    use ns_language_classifier_n_gram::Decision;
    for greeting in ["wesh", "bonjour", "gg wp bonjour gg"] {
        assert_eq!(MODEL.predict(greeting).decision(French), Decision::Allow);
    }
    assert_eq!(MODEL.predict("hello").decision(French), Decision::Block);
    assert_eq!(
        MODEL.predict("bonjour how are you").decision(French),
        Decision::Review
    );
}

#[test]
fn a_majority_cannot_erase_a_clear_language_switch() {
    for text in [
        "écoute take my spot",
        "reviens we can still play the game together after dinner",
        "they want to open a new shop in town dépêche",
        "listen je vais te retrouver dans le prochain salon",
        "on pourra se retrouver pour manger ensemble ce soir hurry",
    ] {
        let result = MODEL.predict(text);
        assert_eq!(
            result.label,
            Label::Ambiguous(AmbiguousReason::MixedText),
            "{text}"
        );
        assert_eq!(result.evidence_bin(), None);
    }
}
