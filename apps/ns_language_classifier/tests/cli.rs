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
    let prediction: serde_json::Value = serde_json::from_str(&result).unwrap();
    assert_eq!(prediction["label"]["value"], "mixed_text");
    assert!(prediction.get("decision").is_none());
}

#[test]
fn double_dash_treats_flags_as_chat_text() {
    assert!(run(&["--help"]).contains("stdin"));
    let prediction: serde_json::Value = serde_json::from_str(&run(&["--", "--help"])).unwrap();
    assert_eq!(prediction["words"], 1);
}

#[test]
fn french_learner() {
    for (message, expected) in [
        ("bonjour", "allow"),
        ("hello", "block"),
        ("gg wp", "allow"),
        ("😂", "allow"),
        ("salam khoobi", "block"),
        ("Je suis very tired", "review"),
        ("hola amigo", "review"),
    ] {
        let output: serde_json::Value =
            serde_json::from_str(&run(&["--target", "fr", message])).unwrap();
        assert_eq!(output["decision"], expected, "{message}");
    }
}
