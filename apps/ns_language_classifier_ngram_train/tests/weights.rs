use ns_language_classifier_ngram_train::{WEIGHTS, train};

#[test]
fn committed_weights_match_the_training_data() {
    let saved = std::fs::read_to_string(WEIGHTS).unwrap();
    assert!(
        train() == saved,
        "Refresh the weights with cargo run -p ns_language_classifier_ngram_train"
    );
}
