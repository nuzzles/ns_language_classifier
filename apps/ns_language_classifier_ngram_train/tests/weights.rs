use ns_language_classifier_ngram_train::{WEIGHTS, train};
use ns_ngram_weights::ArchivedWeights;

#[test]
fn committed_weights_match_the_training_data() {
    let saved = std::fs::read(WEIGHTS).unwrap();
    assert!(
        train().encode().unwrap().as_slice() == saved,
        "Refresh the weights with cargo run -p ns_language_classifier_ngram_train"
    );
}

#[test]
fn embedded_lookups_match_the_training_tables() {
    let trained = train();
    // An embedded file may start at any byte offset.
    let mut bytes = vec![0];
    bytes.extend_from_slice(&trained.encode().unwrap());
    let model = ArchivedWeights::read(&bytes[1..]).unwrap();
    for (key, counts) in trained.counts {
        assert_eq!(model.counts_for(key), Some(counts), "{key:?}");
    }
    for (word, languages) in trained.vocabulary {
        assert_eq!(model.languages_for(&word), Some(languages), "{word}");
    }
    for word in trained.unsupported {
        assert!(model.is_unsupported(&word), "{word}");
    }
    for word in trained.romanized {
        assert!(model.is_romanized(&word), "{word}");
    }
}

#[test]
fn rejects_incomplete_weights() {
    assert!(ArchivedWeights::read(&[0; 8]).is_err());
}

#[test]
fn rejects_weights_from_a_different_format() {
    let mut weights = train();
    weights.format = *b"NSGRAM00";
    assert!(ArchivedWeights::read(&weights.encode().unwrap()).is_err());
}
