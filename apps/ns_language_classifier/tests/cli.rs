#![cfg(not(target_arch = "wasm32"))]

use std::process::Command;

fn run(args: &[&str]) -> String {
    let output = Command::new(env!("CARGO_BIN_EXE_ns_language_classifier"))
        .args(args)
        .output()
        .unwrap();
    assert!(output.status.success(), "{output:?}");
    String::from_utf8(output.stdout).unwrap()
}

#[test]
fn words_form_one_message() {
    let result = run(&["Je", "suis", "very", "tired"]);
    assert_eq!(result.trim(), classifier::predict("Je suis very tired"));
}

#[test]
fn double_dash_treats_flags_as_chat_text() {
    assert!(run(&["--help"]).contains("stdin"));
    assert_eq!(run(&["--", "--help"]).trim(), classifier::predict("--help"));
}
