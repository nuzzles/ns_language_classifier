use crate::compare::{Cases, report};
use ns_language_classifier_fasttext::Detector as FastText;
use ns_language_classifier_lingua::Detector as Lingua;
use std::path::Path;

pub fn compare(path: &Path, cases: &Cases) -> Result<(), Box<dyn std::error::Error>> {
    let ft = FastText::load(&std::fs::read(path)?)?;
    let lingua = Lingua::default();
    report("Lingua", cases, |text| lingua.predict_chat(text));
    for (name, restrict) in [("fastText (176)", false), ("fastText (3)", true)] {
        report(name, cases, |text| ft.predict_chat(text, restrict));
    }
    Ok(())
}
