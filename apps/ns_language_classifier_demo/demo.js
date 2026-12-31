const $ = (id) => document.getElementById(id);
const input = $("message");
const explanations = {
  possible_transliteration: "Several words resemble Persian written with Latin letters.",
  unknown: "Too few fragments match the training data.",
  unsupported: "The script or vocabulary suggests another language.",
  non_linguistic: "No words remain after filtering links, mentions, numbers and symbols.",
  shorthand: "All the words are common chat abbreviations.",
  ambiguous: "There’s too little distinctive text. Try adding a few words.",
  mixed: "Different words point to different languages.",
};

function displayName(label) {
  if (label === "possible_transliteration") return "Possible transliterated Persian";
  if (label === "mixed") return "Mixed languages";
  if (label === "unsupported") return "Unsupported language";
  if (label === "non_linguistic") return "Non-linguistic";
  return label[0].toUpperCase() + label.slice(1);
}

function showGrams(grams, languages) {
  $("evidence").hidden = !grams.length;
  $("grams").replaceChildren();
  for (const gram of grams) {
    const button = document.createElement("button");
    button.textContent = gram.text;
    button.dir = "auto";
    button.onclick = () => {
      for (const item of $("grams").children) {
        item.setAttribute("aria-pressed", item === button);
      }
      $("counts").textContent = languages.map((name, i) => name + " " + gram.counts[i]).join("  ·  ");
    };
    $("grams").append(button);
  }
  $("grams").firstChild?.click();
}

function start() {
  const model = window.wasmBindings.Classifier.train();
  const languages = JSON.parse(model.languages()).map(displayName);
  $("description").textContent = languages.join(" · ") + " — Runs in your browser.";

  function update() {
    const text = input.value.trim();
    $("clear").disabled = !input.value;
    if (!text) {
      $("label").textContent = "Waiting for text";
      $("time").textContent = "";
      $("reason").textContent = "Type a message or try an example.";
      showGrams([], languages);
      return;
    }
    const start = performance.now();
    const { label, votes, words } = JSON.parse(model.predict(text));
    const elapsed = performance.now() - start;
    $("time").textContent = (elapsed < 0.1 ? "< 0.1" : elapsed.toFixed(1)) + " ms";
    $("label").textContent = displayName(label);
    $("reason").textContent = explanations[label] ||
      displayName(label) + " received " + Math.max(...votes) + " of " + words + " possible word votes.";
    showGrams(JSON.parse(model.trigrams(text)), languages);
  }

  function fill(text) {
    input.value = text;
    update();
    input.focus({ preventScroll: true });
  }
  $("samples").onchange = (event) => {
    fill(event.target.value);
    event.target.selectedIndex = 0;
  };
  $("clear").onclick = () => fill("");
  input.addEventListener("input", update);
  update();
}

if (window.wasmBindings) start();
else window.addEventListener("TrunkApplicationStarted", start, { once: true });
