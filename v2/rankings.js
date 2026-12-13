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

const storageKey = "dynoforce.v2.gameScores";
function today() {
  const day = dayKey();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.day === day) return saved;
    localStorage.removeItem(storageKey);
  } catch {}
  return { day, boards: {} };
}
export const localGames = {
  clearExpired: today,
  isRecord(game, value) {
    if (!Number.isFinite(value) || value <= 0) return false;
    const rows = today().boards[game] || [];
    return rows.every((row) => value > row.value);
  },
  record({ game, name, value, demo }) {
    const data = today();
    const ranking = standings(data.boards[game] || [], name, value);
    if (demo) return { ...ranking, status: "Demo · nicht gespeichert" };
    data.boards[game] = ranking.rows;
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      return { ...ranking, status: "Heute auf diesem Tablet" };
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
