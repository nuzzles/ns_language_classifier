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
  const examples = $("samples").querySelectorAll("button");
  const voteCounts = languages.map((language) => {
    const item = document.createElement("span");
    const count = document.createElement("strong");
    item.append(language + " ", count);
    $("votes").append(item);
    return count;
  });

  function update() {
    const text = input.value.trim();
    $("clear").disabled = !input.value;
    for (const button of examples) {
      button.setAttribute("aria-pressed", button.textContent === text);
    }
    if (!text) {
      for (const count of voteCounts) count.textContent = "0";
      $("label").textContent = "Waiting for text";
      $("time").textContent = "";
      $("reason").textContent = "Type a message or try an example.";
      showGrams([], languages);
      return;
    }
    const start = performance.now();
    const { label, votes } = JSON.parse(model.predict(text));
    const elapsed = performance.now() - start;
    $("time").textContent = (elapsed < 0.1 ? "< 0.1" : elapsed.toFixed(1)) + " ms";
    $("label").textContent = displayName(label);
    voteCounts.forEach((count, i) => { count.textContent = votes[i]; });
    $("reason").textContent = explanations[label] || "";
    showGrams(JSON.parse(model.trigrams(text)), languages);
  }

  function fill(text) {
    input.value = text;
    update();
    input.focus({ preventScroll: true });
  }
  for (const button of examples) {
    button.onclick = () => fill(button.textContent);
  }
  $("clear").onclick = () => fill("");
  input.addEventListener("input", update);
  update();
}

if (window.wasmBindings) start();
else window.addEventListener("TrunkApplicationStarted", start, { once: true });
