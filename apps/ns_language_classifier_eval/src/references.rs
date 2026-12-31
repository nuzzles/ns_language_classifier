//! External models are for the native evaluation tool only.
use crate::compare::report;
use fasttext::FastText;
use lingua::{Language as Lingua, LanguageDetectorBuilder};
use ns_languages::Language;
use std::path::Path;

fn supported(label: &str) -> Option<Language> {
    match label {
        "__label__en" => Some(Language::English),
        "__label__fr" => Some(Language::French),
        "__label__fa" => Some(Language::Persian),
        _ => None,
    }
}

pub fn compare(
    path: &Path,
    messages: &[(Language, &str)],
) -> Result<(), Box<dyn std::error::Error>> {
    let ft = FastText::load_model(path)?;
    let dict = ft.dict();
    if dict.nlabels() != 176
        || (0..176)
            .filter_map(|i| supported(dict.get_label(i).ok()?))
            .count()
            != 3
    {
        return Err("expected fastText lid.176 weights with en, fr and fa labels".into());
    }
    let lingua = LanguageDetectorBuilder::from_languages(&[
        Lingua::English,
        Lingua::French,
        Lingua::Persian,
    ])
    .with_preloaded_language_models()
    .build();

    report("Lingua (3)", messages, |text| {
        match lingua.detect_language_of(text)? {
            Lingua::English => Some(Language::English),
            Lingua::French => Some(Language::French),
            Lingua::Persian => Some(Language::Persian),
        }
    });

    // Report the original 176-way winner as well as the highest-ranked
    // supported language. Sorting all classes adds work to the second timing.
    report("fastText (176)", messages, |text| {
        ft.predict(text, 1, 0.0)
            .first()
            .and_then(|p| supported(&p.label))
    });
    report("fastText (3)", messages, |text| {
        ft.predict(text, 176, 0.0)
            .iter()
            .find_map(|p| supported(&p.label))
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn maps_only_supported_iso_codes() {
        assert_eq!(supported("__label__fa"), Some(Language::Persian));
        assert_eq!(supported("__label__fr"), Some(Language::French));
        assert_eq!(supported("__label__en"), Some(Language::English));
        assert_eq!(supported("__label__ar"), None);
    }
}
