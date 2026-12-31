const $ = (id) => document.getElementById(id);
const input = $("message");
const languages = ["English", "French", "Persian"];
const labels = {
  english: "English", french: "French", persian: "Persian",
  possible_transliteration: "Possible transliterated Persian",
  mixed: "Mixed languages", unknown: "Unknown", unsupported: "Unsupported language",
  non_linguistic: "Non-linguistic", shorthand: "Chat shorthand", ambiguous: "Ambiguous",
};
const explanations = {
  possible_transliteration: "Several words resemble Persian written with Latin letters. This is only a hint.",
  unknown: "There’s too little familiar vocabulary to identify this text.",
  unsupported: "The script or vocabulary suggests a language outside the three supported here.",
  non_linguistic: "No words to classify. Emoji, numbers and punctuation don’t need a language label.",
  shorthand: "These chat abbreviations can appear across languages.",
  ambiguous: "There isn’t enough distinctive text yet. Try adding a few more words.",
  mixed: "Different words point to different languages. There’s no single clear choice.",
};
const samples = [
  "Hey, are you free?", "Bonjour, comment ça va ?", "سلام خوبی؟", "Je suis very tired",
  "ok", "gg wp", "😂", "salam khoobi", "Hola amigo", "zqxwvv",
];

function button(text, action) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  element.dir = "auto";
  element.addEventListener("click", action);
  return element;
}

function inspect(gram, selected) {
  for (const item of $("grams").children) {
    item.setAttribute("aria-pressed", item === selected);
  }
  $("caption").textContent = 'Occurrences of “' + gram.text + '” in training';
  const max = Math.max(...gram.counts, 1);
  const rows = languages.map((language, i) => {
    const row = document.createElement("div");
    const bar = document.createElement("div");
    bar.style.setProperty("--amount", (gram.counts[i] / max) * 100 + "%");
    row.append(language, bar, String(gram.counts[i]));
    return row;
  });
  document.querySelector(".counts").replaceChildren(...rows);
}

function showGrams(grams) {
  $("evidence").hidden = grams.length === 0;
  const items = grams.map((gram) => {
    const item = button(gram.text, () => inspect(gram, item));
    return item;
  });
  $("grams").replaceChildren(...items);
  if (grams.length) inspect(grams[0], items[0]);
}

function start() {
  const model = window.wasmBindings.Classifier.train();
  function update() {
    const text = input.value.trim();
    $("clear").disabled = input.value.length === 0;
    for (const item of $("samples").querySelectorAll("button")) {
      item.setAttribute("aria-pressed", item.textContent === text);
    }
    if (!text) {
      $("label").textContent = "Waiting for text";
      $("reason").textContent = "Start typing or pick an example to explore the model.";
      $("time").textContent = "";
      showGrams([]);
      return;
    }
    const start = performance.now();
    const { label, votes, words } = JSON.parse(model.predict(text));
    const elapsed = performance.now() - start;
    $("time").textContent = (elapsed < 0.1 ? "< 0.1" : elapsed.toFixed(1)) + " ms";
    $("label").textContent = labels[label];
    const count = Math.max(...votes);
    const grams = JSON.parse(model.trigrams(text));
    const summary = words === 1 ? "One word points" :
      count + " of " + words + " words " + (count === 1 ? "points" : "point");
    const prompt = grams.length ? " Select a trigram to explore its counts." : "";
    $("reason").textContent = explanations[label] || summary + " to " + labels[label] + "." + prompt;
    showGrams(grams);
  }
  function fill(text) {
    input.value = text;
    update();
    input.focus({ preventScroll: true });
  }
  for (const sample of samples) $("samples").append(button(sample, () => fill(sample)));
  $("clear").onclick = () => fill("");
  input.addEventListener("input", update);
  update();
}

if (window.wasmBindings) start();
else window.addEventListener("TrunkApplicationStarted", start, { once: true });
