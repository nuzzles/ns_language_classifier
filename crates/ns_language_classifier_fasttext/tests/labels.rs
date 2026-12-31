use ns_language_classifier_fasttext::{Detector, supported};
use ns_languages::Language;

#[test]
fn maps_only_supported_codes() {
    assert_eq!(supported("fa"), Some(Language::Persian));
    assert_eq!(supported("fr"), Some(Language::French));
    assert_eq!(supported("en"), Some(Language::English));
    assert_eq!(supported("ar"), None);
}

#[test]
fn rejects_other_formats() {
    assert!(Detector::load(b"NSLIN001").is_err());
}
