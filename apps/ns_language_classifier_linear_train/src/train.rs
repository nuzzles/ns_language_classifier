use burn_tensor::{Device, IndexingUpdateOp, Int, Tensor, TensorData, activation::log_softmax};
use ns_language_classifier_linear::{BUCKETS, CLASSES, LinearModel, features};
use ns_languages::{LANGUAGES, features::tokens};
use std::collections::BTreeSet;

pub fn train() -> Result<LinearModel, &'static str> {
    // Each distinct word gives one example per language that contains it.
    // Store only nonzero features. An entry (bucket, example) means that
    // this fragment contributes one row of scores to that example.
    let mut buckets = Vec::new();
    let mut examples = Vec::new();
    let mut labels = Vec::new();
    for (class, language) in LANGUAGES.iter().enumerate() {
        let words: BTreeSet<_> = tokens(language.training_data()).collect();
        for word in words {
            for bucket in features(&word) {
                buckets.push(bucket as i32);
                examples.push(labels.len() as i32);
            }
            let mut label = [0.0f32; CLASSES];
            label[class] = 1.0;
            labels.push(label);
        }
    }

    let device = Device::flex().autodiff();
    let n = labels.len();
    let indices = |v: Vec<i32>| {
        let len = v.len();
        Tensor::<1, Int>::from_data(TensorData::new(v, [len]), &device)
    };
    let buckets = indices(buckets);
    let examples = indices(examples);
    let labels = Tensor::<2>::from_data(
        TensorData::new(labels.into_flattened(), [n, CLASSES]),
        &device,
    );

    let mut weights = Tensor::<2>::zeros([BUCKETS, CLASSES], &device);
    let mut squared = Tensor::<2>::zeros([BUCKETS, CLASSES], &Device::flex());
    for epoch in 1..=20 {
        // Sum each word's fragment scores. Cross entropy penalizes low
        // probability for its known language. Burn differentiates this loss.
        weights = weights.require_grad();
        let rows = weights.clone().select(0, buckets.clone());
        let logits = Tensor::<2>::zeros([n, CLASSES], &device).select_assign(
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
    LinearModel::new(
        weights
            .into_data()
            .try_to_vec::<f32>()
            .map_err(|_| "expected f32 weights")?,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use ns_languages::Language::{English, French, Persian};

    #[test]
    fn learns_all_three_languages() {
        let model = train().unwrap();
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
