use ns_language_classifier_chat::{
    AmbiguousReason, ContextModel, Detector, Label, Vote, predict_with_context,
};
use ns_languages::{CONTEXT, Language::English};

#[test]
fn packed_context_validates_before_lookup() {
    let model = ContextModel::decode(CONTEXT).unwrap();
    let mut bytes = vec![];
    model.encode(&mut bytes);
    assert_eq!(bytes, CONTEXT);
    for end in [0, 7, 12, 100, bytes.len() - 1] {
        assert!(ContextModel::decode(&bytes[..end]).is_err());
    }
    let n = bytes.len();
    bytes[n - 3] = b'9';
    assert!(ContextModel::decode(&bytes).is_err());
    bytes[8..12].copy_from_slice(&u32::MAX.to_le_bytes());
    assert!(ContextModel::decode(&bytes).is_err());
}

#[test]
fn conflicting_phrases_can_flag_a_switch_despite_unanimous_word_votes() {
    let model = ContextModel::decode(CONTEXT).unwrap();
    let classify = |text| {
        predict_with_context(
            Detector::Linear,
            text,
            Some(&model),
            |_, _| 0.0,
            |_| Vote::Language(English),
        )
    };
    let mixed = classify("I am here avec vous");
    // Single-letter "I" abstains before the detector sees it.
    assert_eq!(mixed.votes, [4, 0, 0]);
    assert_eq!(mixed.label, Label::Ambiguous(AmbiguousReason::MixedText));
    assert_eq!(mixed.evidence_bin(), None);
    let plain = classify("I am here");
    assert_eq!(plain.label, Label::Language(English));
    assert_eq!(
        classify("gg wp I am here gg wp").evidence_bin(),
        plain.evidence_bin()
    );
}

#[test]
fn message_support_cannot_overrule_a_clear_switch_or_transliteration() {
    let context = ContextModel::decode(CONTEXT).unwrap();
    let classify = |text| {
        predict_with_context(
            Detector::Linear,
            text,
            Some(&context),
            |_, _| 100.,
            |word| match word {
                "bonjour" => Vote::Language(ns_languages::Language::French),
                _ => Vote::Language(English),
            },
        )
    };
    for text in [
        "bonjour are you still there",
        "good morning 你好",
        "I am here avec vous",
    ] {
        assert_eq!(
            classify(text).label,
            Label::Ambiguous(AmbiguousReason::MixedText),
            "{text}"
        );
    }
    assert_eq!(
        classify("kiram to koset").label,
        Label::Transliteration(ns_languages::Language::Persian)
    );
}
