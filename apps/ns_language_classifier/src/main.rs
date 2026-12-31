use ns_language_classifier_n_gram::MODEL;
use std::io::{self, BufRead};

fn main() -> io::Result<()> {
    let print = |text: &str| println!("{}", serde_json::to_string(&MODEL.predict(text)).unwrap());
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    if args.is_empty() {
        for line in io::stdin().lock().lines() {
            print(&line?);
        }
    } else {
        print(&args.join(" "));
    }
    Ok(())
}
