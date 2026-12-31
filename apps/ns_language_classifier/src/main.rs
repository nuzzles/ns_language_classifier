// wasm-pack builds the library. Keep the CLI out of cross-target checks too.
#![cfg_attr(target_arch = "wasm32", no_main)]
#![cfg(not(target_arch = "wasm32"))]

mod cli;

use clap::Parser as _;
use classifier::predict;
use std::io::{self, BufRead, Write};

fn main() -> io::Result<()> {
    let args = cli::CliArgs::parse();
    let mut output = io::stdout().lock();
    if args.message.is_empty() {
        for line in io::stdin().lock().lines() {
            writeln!(output, "{}", predict(&line?))?;
        }
    } else {
        writeln!(output, "{}", predict(&args.message.join(" ")))?;
    }
    Ok(())
}
