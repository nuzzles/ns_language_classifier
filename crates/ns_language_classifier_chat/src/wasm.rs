//! Each browser detector keeps its validated model for the lifetime of its WASM instance.
use std::sync::OnceLock;
use wasm_bindgen::JsError;

/// Reject a second constructor before decoding. Invalid bytes leave the slot empty.
pub fn init_once<T, E: AsRef<str>>(
    slot: &'static OnceLock<T>,
    decode: impl FnOnce() -> Result<T, E>,
) -> Result<&'static T, JsError> {
    let already_set = || JsError::new("Weights already initialized for this WASM instance");
    if slot.get().is_some() {
        return Err(already_set());
    }
    let model = decode().map_err(|err| JsError::new(err.as_ref()))?;
    slot.set(model).map_err(|_| already_set())?;
    Ok(slot.get().expect("model was just initialized"))
}
