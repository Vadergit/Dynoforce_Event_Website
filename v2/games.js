import {
  bindEventGames,
  updateEventGamesForce,
  cleanupEventGames,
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
export function playGame(root, id, demo, pull) {
  const arena = root.querySelector(".arena");
  mount(arena, id, root);
  const find = (selector) => arena.querySelector(selector);
  const presets = find(".event-game-presets");
  const meter = find(".event-game-live-force");
  const result = find(".event-game-result");
  const details = root.querySelector(".controls");
  details.append(result, meter, presets);
  if (demo) details.append(root.querySelector(".sim"));
  presets.querySelector("span").textContent = "Maximale Kraft im Spiel";
  const overlay = find("#eventGameOverlay");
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
    hint.textContent =
      value < -1
        ? pull
          ? "Zieh die Hände auseinander."
          : "Drück die Hände zusammen."
        : config[2];
  }
  function sync() {
    presets.hidden = overlay.classList.contains("is-hidden");
    if (demo) {
      slider.max = limit;
      update(Number(slider.value));
    }
  }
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
      cleanupEventGames({ keepSelection: false });
    },
  };
}
