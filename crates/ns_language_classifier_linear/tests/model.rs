use ns_language_classifier_linear::{BUCKETS, CLASSES, LinearModel, features};
use ns_languages::Language::French;

#[test]
fn round_trip_and_reject_invalid_coefficients() {
    let mut weights = vec![0.; BUCKETS * CLASSES];
    for row in features("bonjour") {
        weights[row * CLASSES + 1] = 1.;
    }
    let mut bytes = LinearModel::new(weights).unwrap().encode();
    let model = LinearModel::decode(&bytes).unwrap();
    assert_eq!(model.predict("BONJOUR!"), Some(French));
    assert_eq!(model.predict("@bonjour 123"), None);
    assert!(LinearModel::decode(&bytes[..bytes.len() - 1]).is_err());
    bytes[8..12].copy_from_slice(&f32::NAN.to_le_bytes());
    assert!(LinearModel::decode(&bytes).is_err());
    bytes[0] = 0;
    assert!(LinearModel::decode(&bytes).is_err());
}
