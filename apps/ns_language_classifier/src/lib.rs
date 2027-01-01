//! The CLI and evaluator use the packaged model. WASM receives the bytes at runtime.
#[cfg(target_arch = "wasm32")]
mod wasm;

#[cfg(not(target_arch = "wasm32"))]
pub static MODEL: std::sync::LazyLock<ns_language_classifier_linear::LinearModel> =
    std::sync::LazyLock::new(|| {
        ns_language_classifier_linear::LinearModel::decode(include_bytes!(
            "../../../crates/ns_language_classifier_linear/linear.bin"
        ))
        .expect("invalid linear model, regenerate with pnpm train")
    });
