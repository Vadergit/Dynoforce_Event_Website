// Keep game rankings independent from the Kraftreaktor results collection.
export const eventId = "event-1793444727395";
export const dayKey = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(
    new Date(),
  );
export const keyOf = (name) =>
  name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

export function standings(entries, name, value) {
  const key = keyOf(name);
  const rows = entries.map((entry) => ({ ...entry }));
  const previous = rows.find((row) => keyOf(row.name) === key);
  const own = previous || { name, value };
  if (!previous) rows.push(own);
  own.value = Math.max(own.value, value);
  rows.sort((a, b) => b.value - a.value);
  for (const [index, row] of rows.entries()) {
    row.rank =
      index && rows[index - 1].value === row.value
        ? rows[index - 1].rank
        : index + 1;
  }
  return { rows, own };
}

// New entries are persistent; the previous daily opt-in remains day-limited.
const storageKey = "dynoforce.v2.gameScores.allTime";
const legacyKey = "dynoforce.v2.gameScores";
function readBoards() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.boards && typeof saved.boards === "object") return saved;
  } catch {}
  return { boards: {} };
}
function legacyBoards() {
  try {
    const saved = JSON.parse(localStorage.getItem(legacyKey));
    if (saved?.day === dayKey() && saved.boards) return saved.boards;
    if (saved) localStorage.removeItem(legacyKey);
  } catch {}
  return {};
}
function combinedEntries(data, game) {
  const entries = new Map();
  for (const row of [...(data.boards[game] || []), ...(legacyBoards()[game] || [])]) {
    const key = keyOf(row.name);
    const previous = entries.get(key);
    if (!previous || row.value > previous.value) entries.set(key, row);
  }
  return [...entries.values()];
}
export const localGames = {
  cleanupLegacy: legacyBoards,
  rows(game) {
    const rows=combinedEntries(readBoards(),game).sort((a,b)=>b.value-a.value);
    rows.forEach((row,i)=>{row.rank=i && row.value===rows[i-1].value ? rows[i-1].rank : i+1;});
    return rows;
  },
  isRecord(game, value) {
    if (!Number.isFinite(value) || value <= 0) return false;
    return combinedEntries(readBoards(), game).every((row) => value > row.value);
  },
  record({ game, name, value, demo }) {
    const data = readBoards();
    const ranking = standings(combinedEntries(data, game), name, value);
    if (demo) return { ...ranking, status: "Demo · nicht gespeichert" };
    // Save only explicitly submitted persistent entries, never legacy daily names.
    data.boards[game] = standings(data.boards[game] || [], name, value).rows;
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      return { ...ranking, status: "Auf diesem Tablet gespeichert" };
    } catch {
      return {
        ...ranking,
        status: "Speichern auf diesem Tablet fehlgeschlagen",
      };
    }
  },
};

// Match V1's overall and daily bests. Lower repeat attempts never reduce a score.
export function bestUpdate(previous, value, day, stamp) {
  const dailyBestValue = Math.max(
    value,
    previous?.dailyBestDay === day ? previous.dailyBestValue || 0 : 0,
  );
  const update = {
    dailyBestDay: day,
    dailyBestValue,
    dailyBestAt: stamp,
    updatedAt: stamp,
  };
  if (!previous || value > previous.value) {
    Object.assign(update, {
      value,
      attemptsValues: [value],
      attemptNumber: 1,
      attemptsCompleted: 1,
      scoringMode: "Bester Versuch",
    });
    if (previous) update.previousBestValue = previous.value;
  }
  return update;
}
