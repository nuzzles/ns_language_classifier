use ns_language_classifier_chat::Label;
use ns_language_classifier_linear::{BUCKETS, CLASSES, LinearModel, WEIGHTS, features};
use ns_languages::Language::French;

#[test]
fn round_trip_and_reject_invalid_coefficients() {
    let mut weights = vec![0.; WEIGHTS];
    for row in features("bonjour") {
        weights[row * CLASSES + 1] = 1.;
    }
    let mut bytes = LinearModel::new(weights).unwrap().encode();
    assert_eq!(&bytes[..8], b"NSLIN005");
    assert_eq!(bytes.len(), WEIGHTS + 12 + ns_languages::CONTEXT.len());
    let model = LinearModel::decode(&bytes).unwrap();
    assert_eq!(model.encode(), bytes);
    assert_eq!(model.predict("BONJOUR!").label, Label::Language(French));
    assert_eq!(model.predict("@bonjour 123").votes, [0; 3]);
    assert!(LinearModel::decode(&bytes[..bytes.len() - 1]).is_err());
    let first = bytes[12];
    bytes[12] = 128;
    assert!(LinearModel::decode(&bytes).is_err());
    bytes[12] = first;
    bytes[8..12].copy_from_slice(&f32::NAN.to_le_bytes());
    assert!(LinearModel::decode(&bytes).is_err());
    bytes[0] = 0;
    assert!(LinearModel::decode(&bytes).is_err());
}

#[test]
fn word_and_fragment_features_have_separate_rows() {
    let rows: Vec<_> = features("je").collect();
    let (word, grams) = rows.split_at(6);
    assert!(word.iter().all(|row| *row == word[0]));
    assert!(!grams.is_empty());
    assert!(grams.iter().all(|row| *row < word[0]));
    assert!(rows.iter().all(|row| *row < BUCKETS));
    assert!(features("JE!").eq(rows));
}

#[test]
fn rejects_stale_weights_and_handles_an_empty_table() {
    let mut old = b"NSLIN004".to_vec();
    old.resize(8 + WEIGHTS * 4, 0);
    assert!(LinearModel::decode(&old).is_err());
    let empty = LinearModel::new(vec![0.; WEIGHTS]).unwrap();
    assert_eq!(
        LinearModel::decode(&empty.encode())
            .unwrap()
            .predict("bonjour")
            .votes,
        [0; 3]
    );
}

#[test]
fn message_features_capture_order_and_count_each_row_once() {
    use ns_language_classifier_linear::{MESSAGE_BUCKETS, message_features};
    let first = message_features(&["invite".into(), "me".into()]);
    let second = message_features(&["me".into(), "invite".into()]);
    assert_ne!(first, second);
    assert!(first.windows(2).all(|rows| rows[0] < rows[1]));
    assert!(first.iter().all(|&row| row < MESSAGE_BUCKETS));
}
