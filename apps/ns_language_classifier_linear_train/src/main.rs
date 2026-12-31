mod cli;
mod train;

use clap::Parser;
use std::fs;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args = cli::CliArgs::parse();
    let model = train::train()?;
    if let Some(directory) = args.output.parent() {
        fs::create_dir_all(directory)?;
    }
    fs::write(&args.output, model.encode())?;
    println!("Linear model at {}", args.output.display());
    Ok(())
}
