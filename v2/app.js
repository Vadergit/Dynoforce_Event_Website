import QRCode from "qrcode";
import { games, previews, playGame } from "./games.js";
import { hands } from "./hands.js";
import { arrow, artwork } from "./art.js";
import { connect } from "./grip.js";

const $ = (selector) => document.querySelector(selector);
const main = $("main");
const dialog = $("dialog");
let engine, page, game, pull, name, warm, attempts, demo, disconnect;
let force = 0,
  idle,
  frame,
  countdown,
  sample;
const direction = () => (pull ? "Ziehen" : "Drücken");
const action = () =>
  pull ? "Zieh die Hände auseinander." : "Drück die Hände zusammen.";
const kg = (value) => value.toFixed(1).replace(".", ",") + " kg";
const leaderboard = new URL("../#/e/event-1793444727395", location.href).href;
const timeouts = { result: 15000, live: 30000, playing: 30000, pause: 45000 };
let lastForce = 0;
const button = (id, label) =>
  `<button class="primary" id="${id}">${label} ${arrow}</button>`;

function activity() {
  clearTimeout(idle);
  if (page !== "home" || dialog.open)
    idle = setTimeout(home, timeouts[page] ?? 45000);
}
for (const event of ["pointerdown", "input", "keydown"])
  document.addEventListener(event, activity);

function show(next, html, back) {
  engine?.stop();
  engine = null;
  lastForce = 0;
  clearTimeout(countdown);
  cancelAnimationFrame(frame);
  sample = null;
  page = next;
  $("#connect").disabled = ["count", "live", "playing"].includes(page);
  main.innerHTML = `${back ? '<button id="back">' + arrow + "Zurück</button>" : ""}
    <section class="${next}">${html}</section>`;
  if (back) $("#back").onclick = back;
  if (["count", "live", "pause"].includes(page)) {
    const cancel = document.createElement("button");
    cancel.id = "cancel";
    cancel.textContent = "Messung abbrechen";
    cancel.onclick = home;
    main.querySelector("section").append(cancel);
  }
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  activity();
}

function home() {
  dialog.close();
  game = null;
  name = "";
  if (demo) force = 0;
  warm = demo = false;
  attempts = [];
  show(
    "home",
    `<h1>Was möchtest du tun?</h1>
    <div class="choices">
      <button id="play" class="card">${artwork(true)}
        <span class="caption"><span><strong>Spielen</strong>Wähle eines von drei Spielen.</span><i>${arrow}</i></span>
      </button>
      <button id="measure" class="card">${artwork(false)}
        <span class="caption"><span><strong>Kraft messen</strong>Finde heraus, wie stark du bist.</span><i>${arrow}</i></span>
      </button>
    </div>
    <button id="ranking"><canvas aria-label="QR-Code zur Rangliste"></canvas>
      <span><b>Kraftreaktor Challenge</b>Rangliste scannen oder antippen</span> ${arrow}</button>`,
  );
  QRCode.toCanvas($("#ranking canvas"), leaderboard, { scale: 5, margin: 4 });
  $("#ranking").onclick = () => {
    show(
      "ranking",
      `<h1>Kraftreaktor Challenge</h1>
    <p>Scanne den Code für die Kraft-Rangliste.</p><canvas></canvas>
    ${button("view", "Rangliste hier ansehen")}`,
      home,
    );
    $("#view").onclick = () => {
      show(
        "standings",
        `<iframe title="Kraftreaktor Rangliste" src="${leaderboard}"></iframe>`,
        home,
      );
      const board = $("iframe");
      board.onload = () => {
        for (const event of ["pointerdown", "scroll", "keydown"])
          board.contentDocument?.addEventListener(event, activity, true);
      };
    };
    QRCode.toCanvas($(".ranking canvas"), leaderboard, {
      scale: 10,
      margin: 4,
    });
  };
  $("#play").onclick = selectGame;
  $("#measure").onclick = () => {
    game = false;
    prepare();
  };
}

function selectGame() {
  show(
    "games",
    `<h1>Was möchtest du spielen?</h1><div class="game-list">${Object.entries(
      games,
    )
      .map(
        ([id, [title, subtitle]]) =>
          `<button class="card" id="${id}"><canvas></canvas><span><strong>${title}</strong>${subtitle}</span></button>`,
      )
      .join("")}</div>`,
    home,
  );
  engine = previews();
  for (const id of Object.keys(games))
    $("#" + id).onclick = () => {
      game = id;
      choose();
    };
}

function prepare() {
  show(
    "prepare",
    `<h1>Wer ist dran?</h1>
    <form><label for="name">Dein Vorname oder Spitzname</label>
    <input id="name" placeholder="Name eingeben" maxlength="22" autocomplete="off" required>
    <label class="check"><input type="checkbox" required>Ich bin aufgewärmt.</label>
    ${button("next", "Weiter")}</form>`,
    home,
  );
  const input = $("#name"),
    check = $(".check input");
  function validate() {
    name = input.value;
    warm = check.checked;
    $("#next").disabled = !name.trim() || !warm;
  }
  input.value = name;
  check.checked = warm;
  $("form").oninput = validate;
  validate();
  $("form").onsubmit = (e) => {
    e.preventDefault();
    choose();
  };
}

function choose() {
  show(
    "choose",
    `<h1>Wie möchtest du ${game ? "spielen" : "messen"}?</h1>
    <div class="choices">
    ${[true, false]
      .map(
        (out) => `<button class="card" id="${out ? "pull" : "push"}">
      ${hands(out)}<strong>${out ? "Ziehen" : "Drücken"}</strong>
      ${out ? "Hände auseinander" : "Hände zusammen"}</button>`,
      )
      .join("")}</div>`,
    game ? selectGame : prepare,
  );
  $("#pull").onclick = () => {
    pull = true;
    guide();
  };
  $("#push").onclick = () => {
    pull = false;
    guide();
  };
}

function guide() {
  attempts = [];
  if (demo) force = 0;
  demo = false;
  show(
    "guide",
    `<h1>So geht’s</h1>
    <div class="lesson">
      ${hands(pull)}
      <div class="copy"><h2>${direction()}</h2>
      <p>${pull ? "Hake die Finger beider Hände oben in die inneren Mulden." : "Lege die Handflächen aussen an die schrägen Seiten."}</p>
      <p><b>${action()}</b></p>
      <p>${game ? games[game][2] : "Du hast drei Versuche. Dein bester zählt."}</p>
      ${game ? '<label class="check"><input type="checkbox" id="warm">Ich bin aufgewärmt.</label>' : ""}
      ${button("start", disconnect ? (game ? "Spiel starten" : "Messung starten") : "Bluetooth verbinden")}
      ${disconnect ? "" : '<button id="demo">Ohne Griff ausprobieren</button>'}</div>
    </div>`,
    choose,
  );
  if (game) {
    const check = $("#warm");
    check.checked = warm;
    const update = () => {
      warm = check.checked;
      $("#start").disabled = !!disconnect && !warm;
      if ($("#demo")) $("#demo").disabled = !warm;
    };
    check.onchange = update;
    update();
  }
  $("#start").onclick = () => (disconnect ? begin() : connection());
  if ($("#demo"))
    $("#demo").onclick = () => {
      demo = true;
      begin();
    };
}

function begin() {
  if (demo) force = 0;
  if (game) {
    show(
      "playing",
      `<div class="arena"></div><div class="controls"><div class="game-nav"><button id="leave">Spiel beenden</button><button id="expand" aria-label="Vollbild umschalten">${$("#full").innerHTML}</button></div><h2>${games[game][0]}</h2><p class="gameHint"></p></div>
    ${demo ? '<label class="sim">Demo · Kraft mit dem Regler steuern<input type="range" min="0" step=".1" value="0"></label>' : ""}`,
    );
    $("#leave").onclick = home;
    $("#expand").hidden = !document.fullscreenEnabled;
    $("#expand").onclick = $("#full").onclick;
    engine = playGame($(".playing"), game, demo, pull);
    sample = engine.update;
    sample(force * (pull ? 1 : -1));
    return;
  }
  let n = 3;
  show(
    "count",
    `<h2>Versuch ${attempts.length + 1} von 3</h2>
    <strong id="number">3</strong><p>Halte den Griff noch locker.</p>`,
  );
  function tick() {
    if (Math.abs(force) >= 2) {
      $("#number").textContent = "Locker lassen";
      n = 4;
    } else if (--n === 0) {
      live();
      return;
    } else $("#number").textContent = n;
    countdown = setTimeout(tick, 1000);
  }
  countdown = setTimeout(tick, 1000);
}

function live() {
  show(
    "live",
    `<h1>Jetzt ${direction().toLowerCase()}!</h1>
    <div class="board"><b id="status"></b>
      <output>0,0 kg</output>
      <div class="track"><div id="bar"></div><div id="marker"></div></div>
      <p id="tip">${action()}</p>
    </div>
    ${demo ? '<label class="sim">Demo · Kraft mit dem Regler simulieren<input type="range" min="0" max="60" step=".1" value="0"></label>' : ""}`,
  );
  let peak = 0,
    released;
  const status = $("#status"),
    tip = $("#tip");
  sample = (value) => {
    if (value >= 2) {
      peak = Math.max(value, peak);
      released = null;
    }
  };
  if (demo) {
    const slider = $("input");
    slider.oninput = () => {
      force = Number(slider.value) * (pull ? 1 : -1);
      sample(Math.abs(force));
    };
    slider.onchange = () => {
      force = 0;
      slider.value = 0;
    };
  }
  function update(now) {
    const value = force * (pull ? 1 : -1);
    const percent = Math.max(0, Math.min(100, value * (100 / 60)));
    $("output").textContent = kg(Math.max(0, value));
    $("#marker").style.left = $("#bar").style.width = percent + "%";
    let hint = action();
    status.textContent =
      "Versuch " + (attempts.length + 1) + " von 3 · Bestwert " + kg(peak);
    if (peak) {
      hint = "Zum Beenden locker lassen.";
      if (Math.abs(value) < 2) {
        released ??= now;
        if (now - released >= 600) {
          attempts.push(peak);
          return attempts.length === 3 ? result() : pause();
        }
      } else released = null;
    } else if (demo) hint = "Schiebe den Regler und lass ihn los.";
    tip.textContent = value <= -2 ? "Andere Richtung! " + action() : hint;
    frame = requestAnimationFrame(update);
  }
  frame = requestAnimationFrame(update);
}

function pause() {
  show(
    "pause",
    `<h2>Versuch ${attempts.length} von 3</h2><strong class="score">${kg(attempts.at(-1))}</strong>
    <p>Mach eine kurze Pause.</p>${button("again", "Nächster Versuch")}`,
  );
  $("#again").onclick = begin;
}

function result() {
  show(
    "result",
    `<h1>Geschafft, <span id="who"></span>!</h1>
    <p>${demo ? "Demo · " : ""}Dein bester Versuch · ${direction()}</p>
    <strong class="score">${kg(Math.max(...attempts))}</strong>
    <p>${attempts.map(kg).join(" · ")}</p>
    <div class="actions"><button id="again">Noch einmal</button>${button("done", "Fertig")}</div>`,
  );
  $("#who").textContent = name.trim();
  $("#done").onclick = home;
  $("#again").onclick = () => {
    attempts = [];
    begin();
  };
}

function connection(message) {
  const supported = !!navigator.bluetooth;
  $("#powerHelp").hidden = !!disconnect || !supported;
  $("#message").textContent =
    message ||
    (disconnect
      ? "Der Griff ist verbunden."
      : supported
        ? "Tippe auf „Bluetooth verbinden“ und wähle „DynoGrip“ aus der Liste."
        : "Öffne die Seite in Chrome auf dem Android-Tablet, um den Griff zu verbinden. Ohne Griff kannst du die Demo nutzen.");
  $("#pair").hidden = !supported;
  $("#pair").textContent = disconnect ? "Trennen" : "Bluetooth verbinden";
  dialog.showModal();
  activity();
}
function setConnected(stop) {
  disconnect = stop;
  force = 0;
  $("#connect span").textContent = stop ? "Verbunden" : "Bluetooth verbinden";
  $("#connect").classList.toggle("connected", !!stop);
  if (
    page === "guide" ||
    page === "count" ||
    page === "playing" ||
    page === "live" ||
    page === "pause" ||
    page === "result"
  )
    guide();
}
$("#pair").onclick = async () => {
  if (disconnect) {
    dialog.close();
    const stop = disconnect;
    disconnect = null;
    stop();
    return;
  }
  $("#pair").disabled = true;
  $("#message").textContent =
    "Wähle deinen Griff aus und warte auf die Verbindung.";
  try {
    const stop = await connect(
      (value) => {
        if (!demo) {
          force = value;
          sample?.(value * (pull ? 1 : -1));
          // Ignore the constant BLE stream, zero drift and a stuck grip.
          if (
            ["live", "playing"].includes(page) &&
            Math.abs(value - lastForce) > 0.6
          ) {
            if (Math.abs(value) > 0.8 || Math.abs(lastForce) > 0.8) activity();
            lastForce = value;
          }
        }
      },
      () => {
        const lost = !!disconnect;
        setConnected(null);
        if (lost)
          connection(
            "Die Verbindung wurde getrennt. Verbinde den Griff erneut.",
          );
      },
    );
    dialog.close();
    setConnected(stop);
  } catch (error) {
    dialog.close();
    if (error.name === "NotFoundError")
      connection(
        "Kein Griff ausgewählt. Tippe auf „Bluetooth verbinden“, um erneut zu suchen.",
      );
    else
      connection(
        "Verbindung fehlgeschlagen. Ist der Griff eingeschaltet und von anderen Geräten getrennt?",
      );
  } finally {
    $("#pair").disabled = false;
  }
};
$("#connect").onclick = () => connection();
$("#close").onclick = () => dialog.close();
$("#home").onclick = home;
$("#full").hidden = !document.fullscreenEnabled;
$("#full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
home();
