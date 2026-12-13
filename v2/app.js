import { eventId, localGames } from "./rankings.js";
import { gameRankingsMarkup, gameRows, isGameRecord, compareGame, impulseFormat, boardKey } from "./game-rankings.js";
import QRCode from "qrcode";
import { games, previews, playGame } from "./games.js";
import { hands } from "./hands.js";
import { arrow, artwork, cup } from "./art.js";
import { connect } from "./grip.js";

const eventService = () => import("./event.js");
const native = window.DynoAndroid;
const publicOrigin = "https://event.dynoforce.ch/";
let nativeFullscreen = true, reconnectTimer, reconnectAttempt = 0, connectingGrip = false;
const privacyUrl = new URL("../#/privacy/" + eventId, location.href).href;
let gender = "",
  publish = false,
  pending = false,
  resultClock;

const $ = (selector) => document.querySelector(selector);
const main = $("main");
const dialog = $("dialog");
let engine, page, game, pull, name, warm, demo, disconnect;
let force = 0,
  idle,
  frame,
  countdown,
  sample;
const direction = () => (pull ? "Ziehen" : "Drücken");
const action = () =>
  pull ? "Zieh die Hände auseinander." : "Drück die Hände zusammen.";
const kg = (value) => value.toFixed(1).replace(".", ",") + " kg";
const leaderboard = new URL("../#/e/" + eventId, location.href).href;
const timeouts = { live: 30000, playing: 30000 };
const resultDuration = 20000;
let lastForce = 0;
let freeBest = {};
let gameBoards = {};
let gameBoardsReady = false;
let rankingWarmup, rankingRefresh;
let onGameBoardsChanged;
let syncStatus={online:navigator.onLine!==false,confirmed:false,pending:0};
let syncService;
function paintSyncStatus(status=syncStatus){
  syncStatus=status;
  const el=$("#sync-status");
  if(!el)return;
  const offline=!status.online||!status.confirmed;
  el.hidden=!offline&&!status.pending&&!status.error&&!status.superseded;
  el.classList.toggle("offline",offline||!!status.error);
  let message=!status.online?"Offline · Rangliste möglicherweise nicht aktuell":!status.confirmed?"Keine bestätigte Serververbindung · Rangliste möglicherweise nicht aktuell":status.flushing?"Synchronisierung läuft …":status.pending?"Synchronisierung ausstehend":"Online";
  if(status.pending)message+=" · "+status.pending+" lokal gespeicherte Resultate warten auf Synchronisierung";
  if(status.error)message+=" · Synchronisierung nicht möglich, Resultate bleiben lokal gespeichert";
  if(status.superseded)message+=" · "+status.superseded+" vorläufige Spielrekorde inzwischen übertroffen";
  if(page==="home") {
    message=offline?"Offline · Rangliste möglicherweise nicht aktuell":status.error?"Synchronisierung ausstehend":status.flushing?"Synchronisierung läuft …":status.pending?"Synchronisierung ausstehend":"Spielrekorde abgeglichen";
    if(status.pending)message+=" · "+status.pending+" ausstehend";
  }
  el.textContent=message;
  paintPendingResults();
}
function paintPendingResults(){
  const el=$("#pending-results");if(!el)return;
  const rows=syncService?.pendingResults()||[];
  el.hidden=!rows.length;
  el.replaceChildren();
  if(!rows.length)return;
  const h=document.createElement("h2");h.textContent="Lokal gespeicherte Resultate · noch nicht synchronisiert";el.append(h);
  for(const row of rows){const p=document.createElement("p");p.textContent=[row.name,row.game?games[row.game][0]:"Kraftmessung",row.mode==="pull"?"Ziehen":"Drücken",row.gender==="male"?"Mann":"Frau",row.game?impulseFormat(row.value)+" · "+row.points+" Punkte":kg(row.value)].join(" · ");el.append(p);}
}
function updateGameBoards(boards) {
  const changed = !gameBoardsReady || JSON.stringify(boards) !== JSON.stringify(gameBoards);
  gameBoards = boards;
  gameBoardsReady = true;
  if (changed) onGameBoardsChanged?.();
}
function warmRankingCache() {
  if (!rankingWarmup) rankingWarmup = eventService().then(service=>{
    syncService=service;
    service.subscribeGameRankings(updateGameBoards);
    service.subscribeSyncStatus(paintSyncStatus);
    service.warmRankings();
    return service;
  }).catch(error=>{rankingWarmup=null;throw error;});
  return rankingWarmup;
}
async function refreshGameBoards() {
  if (rankingRefresh) return rankingRefresh;
  rankingRefresh = warmRankingCache().then(service=>service.readGameRankings()).then(updateGameBoards).catch(()=>{}).finally(()=>{rankingRefresh=null;});
  return rankingRefresh;
}
let releasePageListeners;
const button = (id, label) =>
  `<button class="primary" id="${id}">${label} ${arrow}</button>`;

function activity() {
  clearTimeout(idle);
  if (page === "result") return;
  if (page !== "home" || dialog.open)
    idle = setTimeout(home, timeouts[page] ?? 45000);
}
for (const event of ["pointerdown", "input", "keydown"])
  document.addEventListener(event, activity);

function show(next, html, back) {
  releasePageListeners?.();
  releasePageListeners = null;
  clearInterval(resultClock);
  pending = false;
  engine?.stop();
  engine = null;
  lastForce = 0;
  clearTimeout(countdown);
  cancelAnimationFrame(frame);
  sample = null;
  page = next;
  $("#full").hidden = page !== "home" || (!native && !document.fullscreenEnabled);
  $("#android-settings").hidden = !native || page !== "home";
  $("#connect").disabled = ["count", "live", "playing", "result", "record-entry"].includes(
    page,
  );
  main.innerHTML = `${back ? '<button id="back">' + arrow + "Zurück</button>" : ""}
    <section class="${next}">${html}</section>`;
  if (back) $("#back").onclick = back;
  if (["count", "live"].includes(page)) {
    const cancel = document.createElement("button");
    cancel.id = "cancel";
    cancel.textContent = "Messung abbrechen";
    cancel.onclick = home;
    main.querySelector("section").append(cancel);
  }
  paintSyncStatus();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  activity();
}

function home() {
  freeBest = {};
  dialog.close();
  game = null;
  name = "";
  if (demo) force = 0;
  warm = demo = false;
  gender = "";
  publish = false;
  localGames.cleanupLegacy();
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
    <button id="ranking" class="card">
      ${cup}<span class="rank-title"><strong>Ranglisten</strong>Kraftreaktor Challenge &amp; Spiele<span id="sync-status" role="status" aria-live="polite" hidden></span></span>
      <span class="scan">Kraft-Rangliste<br>scannen</span>
      <canvas aria-label="QR-Code zur Kraftreaktor Challenge"></canvas>
      <i>${arrow}</i>
    </button>`,
  );
  QRCode.toCanvas($("#ranking canvas"), native?new URL("#/e/"+eventId,publicOrigin).href:leaderboard, { scale: 5, margin: 4 });
  $("#ranking").onclick = showRankings;
  $("#play").onclick = selectGame;
  $("#measure").onclick = () => {
    game = false;
    prepare();
  };
}

function showRankings() {
  show("rankings-page", `<h1>Ranglisten</h1>
    <div class="modes ranking-tabs" aria-label="Rangliste auswählen">
      <button id="view">Kraftreaktor Challenge</button>
      ${Object.entries(games).map(([id,[title]])=>`<button id="${id}">${title}</button>`).join("")}
    </div><p id="sync-status" role="status" aria-live="polite" hidden></p><div id="pending-results" hidden></div><div id="list" aria-live="polite"></div>`,home);
  paintPendingResults();
  const tabs=$(".ranking-tabs"),list=$("#list");
  let selected="view";
  let board;
  const gamePanel=document.createElement("div");
  gamePanel.hidden=true;
  list.append(gamePanel);
  function paintGame(){
    if(selected==="view"||!gamePanel.isConnected)return;
    const html=gameBoardsReady?gameRankingsMarkup(gameBoards,selected):"<p>Rangliste wird geladen …</p>";
    if(gamePanel.dataset.rendered!==html){gamePanel.innerHTML=html;gamePanel.dataset.rendered=html;}
  }
  onGameBoardsChanged=paintGame;
  releasePageListeners=()=>{if(onGameBoardsChanged===paintGame)onGameBoardsChanged=null;};
  function openBoard(id) {
    selected=id;
    for(const tab of tabs.children) tab.setAttribute("aria-pressed",tab.id===id);
    if(id==="view") {
      gamePanel.hidden=true;
      if(board){board.hidden=false;return;}
      board=document.createElement("iframe");
      board.title="Kraftreaktor Ranglisten";
      board.src=leaderboard;
      board.onload=()=>{
        try {
          const doc=board.contentDocument;
          if(!doc)return;
          const style=doc.createElement("style");
          style.textContent=".public-event-shell .content-inner{max-width:none!important;width:100%}.public-event-shell .content{padding:4px!important}html.mobile-layout .public-event-shell .content{padding:4px!important}";
          doc.head.append(style);
          for(const event of ["pointerdown","scroll","keydown"])doc.addEventListener(event,activity,true);
        }catch{}
      };
      list.prepend(board);
    }else {
      if(board)board.hidden=true;
      gamePanel.hidden=false;
      paintGame();
      if(!gameBoardsReady)void refreshGameBoards().then(()=>{
        if(!gamePanel.isConnected||selected!==id)return;
        if(gameBoardsReady)paintGame();
        else {gamePanel.innerHTML="<p>Rangliste momentan nicht verfügbar.</p>";gamePanel.dataset.rendered="";}
      });
    }
  }
  for(const tab of tabs.children)tab.onclick=()=>openBoard(tab.id);
  openBoard("view");
}

function selectGame() {
  freeBest = {};
  gender = "";
  name = "";
  void refreshGameBoards();
  game = null;
  if (demo) force = 0;
  demo = false;
  show(
    "games",
    `<h1>Was möchtest du spielen?</h1>
    <div class="game-list">${Object.entries(games)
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
  // The pre-registration form is exclusively for force measurements.
  if (game) return choose();
  publish = false;
  show(
    "prepare",
    `<h1>Kraft messen</h1>
  <form>
    <label for="name">Dein Vorname oder Spitzname</label>
    <input id="name" placeholder="Name eingeben" maxlength="22" autocomplete="off" enterkeyhint="done" required>
    <fieldset><legend>Kategorie für die Rangliste</legend>
    <label><input type="radio" name="gender" value="female" required>Frau</label>
    <label><input type="radio" name="gender" value="male" required>Mann</label></fieldset>
    <label class="check"><input type="checkbox" required>Ich bin aufgewärmt.</label>
    ${button("next", "Weiter")}
    <aside class="notice"><div><span id="notice">Event-Anmeldung wird geprüft …</span>
    <a id="privacy" href="${privacyUrl}">Datenschutz beim Event</a></div><canvas aria-label="QR-Code zum Datenschutz"></canvas></aside>
  </form>`,
    home,
  );
  const form = $("form"),
    input = $("#name");
  QRCode.toCanvas($(".notice canvas"), native?new URL("#/privacy/"+eventId,publicOrigin).href:privacyUrl, { scale: 4, margin: 3 });
  $("#privacy").onclick = (e) => {
    e.preventDefault();
    show(
      "standings",
      `<iframe title="Datenschutzhinweise" src="${privacyUrl}"></iframe>`,
      prepare,
    );
    $("iframe").onload = (e) =>
      e.target.contentDocument?.addEventListener("scroll", activity, true);
  };
  let checking = true;
  input.value = name;
  if (!game) {
    if (gender) form.elements.gender.value = gender;
    $(".check input").checked = warm;
    const ready = eventService()
      .then((service) => service.authorized())
      .catch(() => false);
    Promise.race([
      ready,
      new Promise((resolve) => setTimeout(() => resolve(false), 4000)),
    ]).then((ok) => {
      if (!form.isConnected) return;
      checking = false;
      publish = ok;
      $("#notice").textContent = ok
        ? "Dein Name, deine Kategorie und dein bester Messwert werden lokal gespeichert und bei bestehender Internetverbindung öffentlich synchronisiert."
        : "Nur Vergleich · Die Anmeldung des Veranstalters fehlt oder das Event ist nicht verfügbar. Deine Messung wird nicht veröffentlicht.";
      validate();
    });
  }
  function validate() {
    name = input.value;
    if (!game) {
      gender = form.elements.gender.value;
      warm = $(".check input").checked;
    }
    $("#next").disabled =
      checking || !name.trim() || (!game && (!warm || !gender));
  }
  input.onfocus = () => {
    const viewport = window.visualViewport;
    const reveal = () => {
      if (document.activeElement !== input) return;
      const box = input.getBoundingClientRect();
      if (box.bottom > (viewport?.height || innerHeight) - 14)
        input.scrollIntoView({ block: "start" });
    };
    viewport?.addEventListener("resize", reveal);
    input.onblur = () => viewport?.removeEventListener("resize", reveal);
    setTimeout(reveal, 300);
  };
  form.oninput = validate;
  validate();
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!$("#next").disabled) {
      name = name.trim();
      choose();
    }
  };
}

function choose() {
  show(
    "choose",
    `<div class="choice-heading"><h1>Wie möchtest du ${game ? "spielen" : "messen"}?</h1>
    <p>Nimm den DynoGrip aus der Halterung und wähle deine Grifftechnik.</p></div>
    ${game ? `<fieldset class="game-category"><legend>Kategorie</legend><label><input type="radio" name="game-gender" value="male" ${gender==="male"?"checked":""}> Mann</label><label><input type="radio" name="game-gender" value="female" ${gender==="female"?"checked":""}> Frau</label></fieldset>` : ""}
    <div class="choices">
    ${[true, false]
      .map(
        (out) => `<button class="card choice-card" id="${out ? "pull" : "push"}">
      <span class="choice-copy"><strong>${out ? "Ziehen" : "Drücken"}</strong>
        <span>${out ? "Hände auseinander" : "Hände zusammen oder Pinch"}</span></span>
      <span class="press-animations">
        ${out ? `<span class="press-example pull-example">${hands(true)}</span>` : `
        <span class="press-example">${hands(false)}<span>Mit beiden Händen</span></span>
        <span class="press-example"><img class="pinch-animation" src="./dynogrip-pinch.svg" alt="Pinch: Daumen gegen Finger drücken"><span>Pinch</span></span>`}
      </span></button>`,
      )
      .join("")}</div>`,
    game ? selectGame : prepare,
  );
  $("#pull").onclick = () => start(true);
  $("#push").onclick = () => start(false);
  if(game){
    const updateCategory=()=>{ $("#pull").disabled=$("#push").disabled=!gender; };
    for(const input of main.querySelectorAll("[name=game-gender]"))input.onchange=()=>{gender=input.value;updateCategory();};
    updateCategory();
  }
}
function start(out) {
  pull = out;
  if (disconnect || demo) begin();
  else {
    if (page === "result") choose();
    pending = true;
    connection();
  }
}
$("#demo").onclick = () => {
  dialog.close();
  demo = true;
  begin();
};
dialog.oncancel = () => {
  pending = false;
};

function begin() {
  if (demo) force = 0;
  if (game) {
    show(
      "playing",
      `<div class="game-nav"><button id="leave"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>Spiel beenden</button></div><div class="arena"></div><div class="controls"><div class="game-title"><small>${direction()}</small><h2>${games[game][0]}</h2><p class="gameHint"></p></div></div>
    ${demo ? '<label class="sim">Demo · Kraftregler<input type="range" min="0" step=".1" value="0"></label>' : ""}`,
    );
    $("#leave").onclick = selectGame;
    engine = playGame($(".playing"), game, demo, pull, (row) => {
      const mode=pull?"pull":"push", key=boardKey(game,mode,gender);
      if (!demo && gameBoardsReady && isGameRecord(gameBoards,game,mode,gender,row) && (!freeBest[key] || compareGame(row,freeBest[key])<0)) {
        freeBest[key]=row;
        freeRecord(row.value,row.points);
        return true;
      }
      return false;
    });
    sample = engine.update;
    sample(force * (pull ? 1 : -1));
    if (!demo && !gameBoardsReady) {
      const notice = document.createElement("p");
      notice.className = "game-ranking-status";
      notice.textContent = "Rangliste wird geladen …";
      $(".game-title").append(notice);
      void refreshGameBoards().then(()=>{ if(notice.isConnected) notice.textContent=gameBoardsReady?"":"Rangliste nicht erreichbar · anonym spielen"; });
    }
    return;
  }
  let n = 3;
  show(
    "count",
    `<h2>${direction()} · Maximalkraft</h2>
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
    status.textContent = "Dein höchster Wert · " + kg(peak);
    if (peak) {
      hint = "Zum Beenden locker lassen.";
      if (Math.abs(value) < 2) {
        released ??= now;
        if (now - released >= 600) {
          return result(Number(peak.toFixed(1)));
        }
      } else released = null;
    } else if (demo) hint = "Schiebe den Regler und lass ihn los.";
    tip.textContent = value <= -2 ? "Andere Richtung! " + action() : hint;
    frame = requestAnimationFrame(update);
  }
  frame = requestAnimationFrame(update);
}

function renderRows(visible, own, format, target = $("#leaders"), showPoints = false) {
  for (const row of visible) {
    const item = document.createElement("li");
    if (row === own) item.className = "mine";
    for (const text of [row.rank + ".", row.name, format(row.value) + (showPoints ? " · " + row.points + " P." : "")]) {
      const cell = document.createElement("span");
      cell.textContent = text;
      item.append(cell);
    }
    target.append(item);
  }
}

function freeRecord(value, points) {
  show(
    "record-entry",
    `<div class="record-entry-card">
      <div class="record-heading"><span class="record-emblem" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 3h8v6a4 4 0 0 1-8 0V3ZM8 5H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-5 3h10m-8-3h6v3"/></svg></span>
      <div><h1>Neuer Rekord!</h1><p>${games[game][0]} · ${impulseFormat(value)} · ${points} Punkte</p></div></div>
      <p>Möchtest du deinen Rekord in die Rangliste eintragen?</p>
      <form>
        <label for="record-name">Dein Vorname oder Spitzname</label>
        <input id="record-name" placeholder="Name eingeben" maxlength="22" autocomplete="off" enterkeyhint="done" required>
        ${button("save-record", "In Rangliste eintragen")}
        <button type="button" id="skip-record">Anonym weiterspielen</button>
        <button type="button" id="leave">Spiel beenden</button>
      </form>
      <small>Dein Name, deine Kategorie, der Gesamtimpuls und die Punkte werden lokal gespeichert und bei Internetverbindung öffentlich in der Event-Rangliste und im PDF angezeigt. Ohne Eintrag wird nichts gespeichert.</small>
    </div>`,
  );
  const form = $(".record-entry form");
  const input = $("#record-name");
  const save = $("#save-record");
  save.disabled = true;
  const viewport = window.visualViewport;
  const card = $(".record-entry-card");
  let revealFrame, blurTimer;
  function reveal() {
    cancelAnimationFrame(revealFrame);
    if (document.activeElement !== input || !input.isConnected) return;
    revealFrame = requestAnimationFrame(() => {
      const top = viewport?.offsetTop || 0;
      const height = viewport?.height || innerHeight;
      const bottom = top + height;
      const inset = Math.max(0, document.documentElement.clientHeight - bottom);
      main.style.setProperty("--keyboard-inset", inset + "px");
      const field = input.getBoundingClientRect();
      const button = save.getBoundingClientRect();
      if (field.top < top + 12 || button.bottom > bottom - 12) {
        const targetBottom = button.bottom - bottom + 12;
        const targetTop = field.top - top - 12;
        window.scrollBy(0, button.bottom - field.top + 24 <= height
          ? (field.top < top + 12 ? targetTop : targetBottom)
          : targetTop);
      }
    });
  }
  function clearKeyboard() {
    clearTimeout(blurTimer);
    cancelAnimationFrame(revealFrame);
    main.style.removeProperty("--keyboard-inset");
    card.classList.remove("keyboard-open");
  }
  function focusRecord() {
    clearTimeout(blurTimer);
    card.classList.add("keyboard-open");
    reveal();
  }
  function blurRecord() {
    // Let the tap on Save/Skip finish before moving the form.
    blurTimer = setTimeout(clearKeyboard, 350);
  }
  input.addEventListener("focus", focusRecord);
  input.addEventListener("blur", blurRecord);
  viewport?.addEventListener("resize", reveal);
  viewport?.addEventListener("scroll", reveal);
  window.addEventListener("resize", reveal);
  releasePageListeners = () => {
    viewport?.removeEventListener("resize", reveal);
    viewport?.removeEventListener("scroll", reveal);
    window.removeEventListener("resize", reveal);
    input.removeEventListener("focus", focusRecord);
    input.removeEventListener("blur", blurRecord);
    clearKeyboard();
  };
  input.oninput = () => { save.disabled = !input.value.trim(); };
  form.onsubmit = (event) => {
    event.preventDefault();
    const entryName = input.value.trim();
    if (entryName && !demo && isGameRecord(gameBoards,game,pull?"pull":"push",gender,{value,points})) {
      result(value, entryName, points);
    } else if (entryName) {
      // Another tab may have recorded an equal or better score meanwhile.
      save.disabled = true;
      form.querySelector("label").textContent = "Der Rekord wurde inzwischen erreicht oder übertroffen.";
    }
  };
  $("#skip-record").onclick = () => start(pull);
  $("#leave").onclick=selectGame;
}

function result(value, entryName = name, points = 0) {
  const newRecord = game && !demo && isGameRecord(gameBoards,game,pull?"pull":"push",gender,{value,points});
  const mode = pull ? "pull" : "push";
  const category = gender === "male" ? "Mann" : "Frau";
  const format = game ? impulseFormat : kg;
  show(
    "result",
    `
    <div class="summary">
      <div class="personal">
        <h2 id="who"></h2>
        ${newRecord ? '<p class="new-record-label" role="status">Neuer Rekord!</p>' : ""}
        <p>${game ? games[game][0] + " · " + direction() + " · " + category : direction() + " · " + category}</p>
        <strong class="score">${format(value)}</strong>${game?`<p>${points} Punkte</p>`:""}
        <b id="rank">Platzierung wird ermittelt …</b>
        <small id="saved">${demo ? "Demo · ohne Eintrag" : game ? "Wird gespeichert …" : publish ? "Wird gespeichert …" : "Ohne öffentlichen Eintrag"}</small>
      </div>
      <div class="board"><h2>${game ? "Rangliste" : "Kraftreaktor Challenge"}</h2>
        <p>${game ? games[game][0] + " · " + direction() + " · " + category : direction() + " · " + category} · Bestwerte</p>
        <ol id="leaders"></ol>
      </div>
    </div>
    <div class="actions">${button("again", game ? "Noch mal spielen" : "Noch mal testen")}
      <button id="change">${pull ? "Zum Drücken" : "Zum Ziehen"}</button>
      <button id="done">${game ? "Spielübersicht" : "Fertig"} (<span id="seconds">${resultDuration / 1000}</span>)</button>
    </div>`,
  );
  const panel = $(".result");
  $("#who").textContent = entryName;
  $("#done").onclick = game ? selectGame : home;
  $("#again").onclick = () => start(pull);
  $("#change").onclick = () => start(!pull);
  const expires = Date.now() + resultDuration;
  resultClock = setInterval(() => {
    const seconds = Math.ceil((expires - Date.now()) / 1000);
    if (seconds <= 0) return game ? selectGame() : home();
    $("#seconds").textContent = seconds;
  }, 200);
  const request = { name: entryName, value, points, gender, mode, publish, demo, game };
  const score = game
    ? eventService().then(service=>service.saveGameRecord(request)).then(boards=>{
        updateGameBoards(boards);
        const rows=gameRows(boards,request.game,request.mode,request.gender);
        const own=rows.find(r=>r.name===request.name&&r.value===request.value&&r.points===request.points)||rows.find(r=>r.name===request.name);
        if(!own)return {rows,own:{rank:"–",value:request.value},status:"Lokal vorgemerkt · Rekord wird geprüft"};
        return {rows,own,status:"Lokal gespeichert · Synchronisierung ausstehend"};
      })
    : eventService().then((service) => service.measurement(request));
  score
    .then(({ rows, own, status }) => {
      if (!panel.isConnected) return;
      $("#rank").textContent =
        `Platz ${own.rank} von ${rows.length}` +
        (own.value > value ? " · Bestwert " + format(own.value) : "");
      $("#saved").textContent = status;
      const visible = rows.slice(0, 5);
      if (!visible.includes(own) && own.name) visible[Math.min(4,visible.length)] = own;
      renderRows(visible,own,format,$("#leaders"),!!request.game);
    })
    .catch(() => {
      if (!panel.isConnected) return;
      $("#rank").textContent = "Rangliste nicht verfügbar";
      $("#saved").textContent =
        request.demo || (!request.game && !request.publish)
          ? "Kein Eintrag. Prüfe die Verbindung."
          : "Speicherung nicht bestätigt. Bitte prüfe die Verbindung.";
    });
}

function connection(message) {
  const supported = !!native || !!navigator.bluetooth;
  $("#demo").hidden = !pending || !!disconnect;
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
  if (stop) demo = false;
  $("#connect span").textContent = stop ? "Verbunden" : "Bluetooth verbinden";
  $("#connect").classList.toggle("connected", !!stop);
  if (stop && pending && page === "choose") begin();
  else if (!stop && ["count", "live", "playing"].includes(page) && !demo)
    choose();
}
$("#pair").onclick = async () => {
  clearTimeout(reconnectTimer);
  if (disconnect) {
    dialog.close();
    const stop = disconnect;
    disconnect = null;
    stop();
    return;
  }
  await pairGrip(false);
};
function scheduleReconnect() {
  if(!native?.hasRemembered()||disconnect||connectingGrip)return;
  clearTimeout(reconnectTimer);
  reconnectTimer=setTimeout(()=>void pairGrip(true),Math.min(10000,800*2**Math.min(reconnectAttempt++,4)));
}
async function pairGrip(remembered) {
  if(connectingGrip||disconnect)return;
  connectingGrip=true;
  $("#pair").disabled = true;
  $("#message").textContent = remembered?"DynoGrip wird erneut verbunden …":"Wähle deinen Griff aus und warte auf die Verbindung.";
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
        if (lost && page !== "result")
          connection(native?"Verbindung getrennt. Automatische Wiederverbindung läuft …":"Die Verbindung wurde getrennt. Verbinde den Griff erneut.");
        scheduleReconnect();
      },
      {remembered},
    );
    reconnectAttempt=0;
    dialog.close();
    setConnected(stop);
  } catch (error) {
    if(remembered){return;}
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
    connectingGrip=false;
    $("#pair").disabled = false;
    if(remembered&&!disconnect)scheduleReconnect();
  }
}
$("#connect").onclick = () => connection();
$("#close").onclick = () => {
  pending = false;
  dialog.close();
};
$("#home").onclick = home;
$("#full").onclick = () => {
  if(native){nativeFullscreen=!nativeFullscreen;void native.setFullscreen(nativeFullscreen);return;}
  return document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
};
$("#android-settings").onclick=showAndroidSettings;
function showAndroidSettings(){
  if(!native)return;
  show("android-settings-page",`<h1>Event-App Einstellungen</h1>
    <form id="android-login"><h2>Veranstalter</h2><p id="android-account">Anmeldestatus wird geprüft …</p>
    <label>E-Mail<input type="email" name="email" autocomplete="username" required></label>
    <label>Passwort<input type="password" name="password" autocomplete="current-password" required></label>
    <button class="primary" type="submit">Anmelden</button><button type="button" id="android-logout">Abmelden</button></form>
    <div class="board android-options"><h2>Tablet-Betrieb</h2><p>Version ${native.version}</p>
    <button class="primary" id="pin-screen">Bildschirm fixieren</button><button class="primary" id="unpin-screen">Fixierung beenden</button>
    <button class="primary" id="check-update">Nach Updates suchen</button><button class="primary" id="open-updates">Downloads öffnen</button><p id="android-info" role="status"></p></div>`,home);
  const form=$("#android-login"), account=$("#android-account"), info=$("#android-info");
  async function refreshAccount(){try{const a=await(await eventService()).androidAccount();if(account.isConnected)account.textContent=a.email?(a.email+(a.allowed?" · Event freigegeben":" · Event nicht freigegeben")):"Nicht angemeldet";}catch{if(account.isConnected)account.textContent="Anmeldestatus nicht verfügbar";}}
  form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector("button[type=submit]");btn.disabled=true;try{const service=await eventService();const ok=await service.androidLogin(form.elements.email.value,form.elements.password.value);form.elements.password.value="";info.textContent=ok?"Anmeldung erfolgreich":"Anmeldung erfolgt, aber Event ist nicht freigegeben";await refreshAccount();}catch(e){info.textContent="Anmeldung fehlgeschlagen. Bitte Daten und Internetverbindung prüfen.";}finally{form.elements.password.value="";btn.disabled=false;}};
  $("#android-logout").onclick=async()=>{try{await(await eventService()).androidLogout();await refreshAccount();}catch(e){info.textContent=e.message;}};
  $("#pin-screen").onclick=()=>native.setKiosk(true).catch(e=>{info.textContent=e.message;});
  $("#unpin-screen").onclick=()=>native.setKiosk(false).catch(e=>{info.textContent=e.message;});
  $("#check-update").onclick=async()=>{info.textContent="Suche nach Updates …";try{const update=await native.checkUpdate();info.textContent=update.available?"Neue Version verfügbar: "+update.tag:"Keine neuere veröffentlichte Android-Version gefunden.";}catch{info.textContent="Updateprüfung derzeit nicht möglich.";}};
  $("#open-updates").onclick=()=>native.openUpdates().catch(e=>{info.textContent=e.message;});
  void refreshAccount();
}
home();
paintSyncStatus();
window.addEventListener("offline",()=>paintSyncStatus({...syncStatus,online:false,confirmed:false}));
window.addEventListener("online",()=>paintSyncStatus({...syncStatus,online:true,confirmed:false}));
void refreshGameBoards();
if(native?.hasRemembered())scheduleReconnect();
