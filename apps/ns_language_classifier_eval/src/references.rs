use crate::compare::report;
use ns_language_classifier_fasttext::{Detector as FastText, supported};
use ns_language_classifier_lingua::Detector as Lingua;
use ns_languages::Language;
use std::path::Path;

pub fn compare(
    path: &Path,
    messages: &[(Language, &str)],
) -> Result<(), Box<dyn std::error::Error>> {
    let ft = FastText::load(&std::fs::read(path)?)?;
    let lingua = Lingua::default();
    report("Lingua (3)", messages, |text| lingua.detect(text));
    for (name, restrict) in [("fastText (176)", false), ("fastText (3)", true)] {
        report(name, messages, |text| {
            supported(&ft.detect(text, restrict)?)
        });
    }
    Ok(())
}
