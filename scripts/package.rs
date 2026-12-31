//! Train first so wasm-pack embeds the latest weights in the npm package.
use clap::Parser;
use ns_language_classifier_ngram_train::{WEIGHTS, write_weights};
use std::path::Path;
use std::process::{Command, ExitCode};

#[derive(Debug, Parser)]
struct Args {
    /// Build an optimized WASM binary for distribution.
    #[arg(long)]
    release: bool,
}

fn main() -> std::io::Result<ExitCode> {
    let args = Args::parse();
    write_weights(Path::new(WEIGHTS))?;

    let mut build = Command::new("wasm-pack");
    build.current_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/../.."));
    build.args([
        "build",
        "apps/ns_language_classifier",
        "--target",
        "web",
        "--out-dir",
        "../../packages/ns-language-classifier-wasm/dist",
        "--out-name",
        "classifier",
        "--no-pack",
        "--no-opt",
    ]);
    if args.release {
        build.arg("--release");
    } else {
        build.arg("--dev").env("CARGO_PROFILE_DEV_DEBUG", "0");
    }
    // wasm-pack forwards --locked and all following arguments to Cargo.
    Ok(if build.arg("--locked").status()?.success() {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    })
}
