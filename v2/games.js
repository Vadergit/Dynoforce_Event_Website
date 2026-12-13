import {
  bindEventGames,
  updateEventGamesForce,
  cleanupEventGames,
  eventGameMetrics,
} from "../app/event-games.js";

export const games = {
  flappy: [
    "Flappy Bird",
    "Fliege durch die Lücken.",
    "Mehr Kraft lässt den Vogel steigen, weniger Kraft lässt ihn sinken.",
  ],
  squirrel: [
    "Squirrel Rush",
    "Springe von Ast zu Ast.",
    "Lass nach dem Start locker. Gib Kraft zum Springen und lass nach jedem Sprung wieder locker.",
  ],
  pong: [
    "Pong",
    "Spiele gegen den Computer.",
    "Mehr Kraft bewegt den Schläger nach oben, weniger Kraft nach unten.",
  ],
};

// Use the original game renderer for the thumbnails as well as the actual game.
function mount(root, id, container = root) {
  root.innerHTML = `<button hidden data-event-game="${id}"></button><div id="eventGamesArena"></div>`;
  bindEventGames(container, { connected: true });
  root.querySelector("[data-event-game]").click();
}

export function previews() {
  const holder = document.createElement("div");
  let frame;
  const queue = Object.keys(games);
  function next() {
    const id = queue.shift();
    if (!id) return;
    mount(holder, id);
    frame = requestAnimationFrame(() => {
      const canvas = document.querySelector("#" + id + " canvas");
      // Copy one rendered frame before the next game takes over the shared engine.
      const source = holder.querySelector("canvas");
      canvas.width = source.width;
      canvas.height = source.height;
      canvas.getContext("2d").drawImage(source, 0, 0);
      cleanupEventGames({ keepSelection: false });
      next();
    });
  }
  next();
  return {
    stop() {
      cancelAnimationFrame(frame);
      cleanupEventGames({ keepSelection: false });
    },
  };
}
export function playGame(root, id, demo, pull, onFinish) {
  const arena = root.querySelector(".arena");
  mount(arena, id, root);
  const find = (selector) => arena.querySelector(selector);
  const presets = find(".event-game-presets");
  const meter = find(".event-game-live-force");
  const result = find(".event-game-result");
  const details = root.querySelector(".controls");
  const panel = document.createElement("div");
  panel.className = "force-panel";
  const cue = document.createElement("p");
  cue.className = "cue";
  panel.append(meter, cue, presets);
  details.append(result, panel);
  const score = result.querySelector("#eventGameResultValue");
  const record = document.createElement("span");
  record.className = "record";
  result.append(record);
  let personalBest = 0;
  const impulse = document.createElement("span");
  result.append(impulse);
  const showImpulse = () => { impulse.textContent = "Gesamtimpuls: " + eventGameMetrics().value.toFixed(3).replace(".",",") + " kN·s"; };
  const updateRecord = () => {
    personalBest = Math.max(personalBest, parseInt(score.textContent, 10) || 0);
    record.textContent =
      personalBest + (personalBest === 1 ? " Punkt" : " Punkte");
  };
  const scores = new MutationObserver(updateRecord);
  scores.observe(score, { childList: true });
  updateRecord();
  if (demo) details.append(root.querySelector(".sim"));
  presets.querySelector("span").textContent = "Maximale Kraft im Spiel";
  const overlay = find("#eventGameOverlay");
  const overlayMessage = find(".event-game-overlay-message");
  const slider = root.querySelector("input");
  const hint = root.querySelector(".gameHint");
  const config = games[id];
  find("canvas").setAttribute("aria-label", config[0] + " Spielfeld");
  find(".event-game-canvas-wrap").style.removeProperty("max-width");
  hint.textContent = config[2];
  let limit = Number(presets.querySelector(".is-selected").dataset.gamePreset);
  function update(value) {
    const kg = Math.max(0, value);
    updateEventGamesForce({
      force: kg,
      signedForce: kg * (pull ? 1 : -1),
      connected: true,
    });
    if (running) showImpulse();
    if (!running) {
      const message = find("#eventGameOverlayText").textContent;
      const help = message.includes("unter 2 kg")
        ? "Kurz locker lassen, bis die Kraft unter 2 kg sinkt."
        : "Zum Start die Kraft im grünen Feld halten.";
      if (cue.textContent !== help) cue.textContent = help;
    }
    const tip =
      value < -1
        ? pull
          ? "Zieh die Hände auseinander."
          : "Drück die Hände zusammen."
        : config[2];
    if (hint.textContent !== tip) hint.textContent = tip;
  }
  let running = false;
  function sync() {
    const active = overlay.classList.contains("is-hidden");
    showImpulse();
    if (running && !active && onFinish?.(eventGameMetrics())) {
      return;
    }
    running = active;
    root.classList.toggle("running", active);
    // Reuse the engine's actual live meter; do not duplicate its start threshold.
    if (active && meter.parentNode !== panel) panel.prepend(meter);
    if (!active && meter.parentNode !== overlayMessage) overlayMessage.append(meter);
    presets.hidden = active;
    cue.textContent = active
      ? ""
      : "Zum Start die Kraft im grünen Feld halten.";
    if (demo) {
      slider.max = limit;
      update(Number(slider.value));
    }
  }
  // The original engine switches its overlay on when a round finishes.
  const observer = new MutationObserver(sync);
  observer.observe(overlay, { attributes: true, attributeFilter: ["class"] });
  presets.addEventListener("click", (event) => {
    const preset = event.target.closest("[data-game-preset]");
    if (preset) {
      limit = Number(preset.dataset.gamePreset);
      if (demo) slider.value = 0;
      sync();
    }
  });
  if (demo) slider.oninput = () => update(Number(slider.value));
  sync();
  return {
    update,
    stop() {
      observer.disconnect();
      scores.disconnect();
      cleanupEventGames({ keepSelection: false });
    },
  };
}
