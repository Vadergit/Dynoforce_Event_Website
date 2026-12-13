import { auth, db } from "../app/firebase.js";
import {
  doc,
  collection,
  where,
  query,
  getDocsFromServer,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  increment,
} from "firebase/firestore";
import { eventId, dayKey, keyOf, standings, bestUpdate } from "./rankings.js";

import { addGameRecord } from "./game-rankings.js";

const eventRef = doc(db, "events", eventId);
const results = collection(db, "results");
function allowed(event, uid) {
  return (
    !!uid && event?.ownerUid === uid && ["Live", "Aktiv"].includes(event.status)
  );
}
export async function authorized() {
  await auth.authStateReady();
  if (!auth.currentUser) return false;
  return allowed(
    (await getDocFromServer(eventRef)).data(),
    auth.currentUser?.uid,
  );
}

function matches(row, mode, gender) {
  const category = String(row.gender || row.sex || row.category).toLowerCase();
  return (
    (row.forceMode || row.direction) === mode &&
    (gender === "male"
      ? ["male", "m", "mann"]
      : ["female", "f", "w", "frau"]
    ).includes(category)
  );
}
async function readRows(mode, gender) {
  const snapshot = await getDocsFromServer(
    query(results, where("eventId", "==", eventId)),
  );
  return snapshot.docs.flatMap((entry) => {
    const row = entry.data();
    if (!matches(row, mode, gender)) return [];
    return [
      {
        ref: entry.ref,
        name: row.participantName || row.name || "Gast",
        value: Number(row.value),
      },
    ];
  });
}

export async function measurement({
  name,
  value,
  gender,
  mode,
  publish,
  demo,
}) {
  const rows = await readRows(mode, gender);
  const ranking = standings(rows, name, value);
  if (!publish || demo)
    return {
      ...ranking,
      status: demo
        ? "Demo · Vergleich ohne Eintrag"
        : "Vergleich · kein öffentlicher Eintrag",
    };
  const uid = auth.currentUser?.uid;
  if (!uid) throw Error("Anmeldung fehlt");
  // Use the V1 result if present. Concurrent new entries share a stable document ID.
  const identity = JSON.stringify([eventId, gender, mode, keyOf(name)]);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(identity),
  );
  const id = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const ref = ranking.own.ref || doc(results, "v2-" + id);
  const best = await runTransaction(db, async (tx) => {
    const event = (await tx.get(eventRef)).data();
    if (
      !allowed(event, uid) ||
      !["Beide", mode === "pull" ? "Ziehen" : "Drücken"].includes(
        event.forceMode,
      )
    )
      throw Error("Event nicht verfügbar");
    const old = (await tx.get(ref)).data();
    const update = bestUpdate(old, value, dayKey(), serverTimestamp());
    if (old) {
      if (
        old.eventId !== eventId ||
        !matches(old, mode, gender) ||
        keyOf(old.participantName || old.name) !== keyOf(name)
      )
        throw Error("Eintrag geändert");
      tx.update(ref, update);
    } else {
      tx.set(ref, {
        ...update,
        ownerUid: uid,
        eventId,
        participantName: name,
        firstName: name,
        lastName: "",
        nameMode: "single",
        gender,
        forceMode: mode,
        unit: "kg",
        createdAt: serverTimestamp(),
      });
    }
    tx.update(eventRef, {
      updatedAt: serverTimestamp(),
      ...(!old ? { participantCount: increment(1) } : {}),
    });
    return Math.max(value, old?.value || 0);
  });
  return {
    ...standings(rows, name, best),
    status: "In der Kraftreaktor-Rangliste gespeichert",
  };
}

export async function readGameRankings() {
  const snapshot=await getDocFromServer(eventRef);
  if (!snapshot.exists()) throw Error("Event nicht verfügbar");
  return snapshot.data().gameRankingsV2 || {};
}
export async function saveGameRecord({game,mode,gender,name,value,points}) {
  await auth.authStateReady();
  const uid=auth.currentUser?.uid;
  if(!uid) throw Error("Veranstalter-Anmeldung fehlt");
  return runTransaction(db,async tx=>{
    const event=(await tx.get(eventRef)).data();
    if(!allowed(event,uid)) throw Error("Event nicht verfügbar");
    const boards=addGameRecord(event.gameRankingsV2||{},game,mode,gender,{name,value,points});
    tx.update(eventRef,{gameRankingsV2:boards});
    return boards;
  });
}
