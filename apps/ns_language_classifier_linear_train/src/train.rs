use burn_tensor::{Device, IndexingUpdateOp, Int, Tensor, TensorData, activation::log_softmax};
use ns_language_classifier_linear::{
    BUCKETS, CLASSES, LinearModel, MESSAGE_BUCKETS, MESSAGE_CLASSES, features, message_features,
};
use ns_languages::{LANGUAGES, features::tokens};
use std::collections::BTreeSet;

pub fn train() -> Result<LinearModel, &'static str> {
    // Train a word vote and a separate check on the whole message. Both
    // tables ship in one file and use the same signed-byte quantization.
    let words = LANGUAGES.iter().enumerate().flat_map(|(class, language)| {
        let words: BTreeSet<_> = tokens(language.training_data()).collect();
        words
            .into_iter()
            .map(move |word| (class, features(&word).collect::<Vec<_>>()))
    });
    let mut weights = fit::<CLASSES>(BUCKETS, words)?;
    let messages = ns_languages::MESSAGES
        .iter()
        .enumerate()
        .flat_map(|(class, data)| {
            data.lines().filter(|s| !s.is_empty()).map(move |text| {
                let mut words = Vec::new();
                for word in tokens(text) {
                    if !ns_languages::SHORTHAND.contains(&word.as_str()) && !words.contains(&word) {
                        words.push(word);
                    }
                }
                (class, message_features(&words))
            })
        });
    weights.extend(fit::<MESSAGE_CLASSES>(MESSAGE_BUCKETS, messages)?);
    LinearModel::new(weights)
}

fn fit<const N: usize>(
    size: usize,
    data: impl Iterator<Item = (usize, Vec<usize>)>,
) -> Result<Vec<f32>, &'static str> {
    // Sparse coordinates map each feature row to its training example.
    let mut buckets = Vec::new();
    let mut examples = Vec::new();
    let mut labels = Vec::new();
    for (class, rows) in data {
        for bucket in rows {
            buckets.push(bucket as i32);
            examples.push(labels.len() as i32);
        }
        let mut label = [0.0f32; N];
        label[class] = 1.0;
        labels.push(label);
    }

    let device = Device::flex().autodiff();
    let n = labels.len();
    let indices = |v: Vec<i32>| {
        let len = v.len();
        Tensor::<1, Int>::from_data(TensorData::new(v, [len]), &device)
    };
    let buckets = indices(buckets);
    let examples = indices(examples);
    let labels = Tensor::<2>::from_data(TensorData::new(labels.into_flattened(), [n, N]), &device);

    let mut weights = Tensor::<2>::zeros([size, N], &device);
    let mut squared = Tensor::<2>::zeros([size, N], &Device::flex());
    for epoch in 1..=20 {
        // Sum each example's feature scores. Cross entropy penalizes low
        // probability for its known language. Burn differentiates this loss.
        weights = weights.require_grad();
        let rows = weights.clone().select(0, buckets.clone());
        let logits = Tensor::<2>::zeros([n, N], &device).select_assign(
            0,
            examples.clone(),
            rows,
            IndexingUpdateOp::Add,
        );
        let loss = (log_softmax(logits, 1) * labels.clone()).sum().neg() / n as f32;
        let grad = weights
            .grad(&loss.backward())
            .ok_or("missing weight gradients")?;
        if epoch == 1 || epoch == 20 {
            println!(
                "Epoch {epoch} mean cross entropy {:.4}",
                loss.into_scalar::<f32>()
            );
        }

        // AdaGrad gives frequent fragments smaller steps as their gradients accumulate.
        squared = squared + grad.clone() * grad.clone();
        let update = grad * 0.1 / (squared.clone().sqrt() + 1e-8);
        weights = Tensor::from_inner(weights.inner() - update);
    }
    weights
        .into_data()
        .try_to_vec::<f32>()
        .map_err(|_| "expected f32 weights")
}

#[cfg(test)]
mod tests {
    use super::*;
    use ns_languages::Language::{English, French, Persian};

    #[test]
    fn packaged_model_matches_training_and_predicts_all_languages() {
        let trained = train().unwrap().encode();
        let bytes = include_bytes!("../../../crates/ns_language_classifier_linear/linear.bin");
        // Floating point kernels can differ slightly across architectures.
        // Check the quantized fit within one signed-byte step and require
        // exactly the same context data and format.
        let end = 12 + ns_language_classifier_linear::WEIGHTS;
        assert_eq!(&trained[..8], &bytes[..8]);
        assert!(trained[end..] == bytes[end..]);
        let scale = |data: &[u8]| f32::from_le_bytes(data[8..12].try_into().unwrap());
        assert!((scale(&trained) - scale(bytes)).abs() < 1e-4);
        assert!(
            trained[12..end]
                .iter()
                .zip(&bytes[12..end])
                .all(|(&a, &b)| (a as i8).abs_diff(b as i8) <= 1),
            "Run pnpm train to refresh the packaged model"
        );
        let model = LinearModel::decode(bytes).unwrap();
        for (text, language) in [
            ("hello friends", English),
            ("bonjour les enfants", French),
            ("سلام دوستان", Persian),
        ] {
            assert_eq!(
                model.predict(text).label,
                ns_language_classifier_chat::Label::Language(language)
            );
        }
    }
}
