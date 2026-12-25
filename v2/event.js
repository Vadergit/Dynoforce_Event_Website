import { auth, db } from "../app/firebase.js";
import {
  doc,
  collection,
  where,
  query,
  onSnapshot,
  getDocsFromServer,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  increment,
} from "firebase/firestore";
import { eventId, dayKey, keyOf, standings, bestUpdate } from "./rankings.js";

import { addGameRecord, isGameRecord, gameRows } from "./game-rankings.js";
import { createOutbox } from "./outbox.js";
import { initializeApp, deleteApp } from "firebase/app";
import { initializeAuth, inMemoryPersistence, updateCurrentUser, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";

const eventRef = doc(db, "events", eventId);
const results = collection(db, "results");
// One shared live subscription per tablet session; Firestore persists its cache in IndexedDB.
let currentEvent, forceDocs;
let stopEvent, stopForce;
let forceServerConfirmed = false, eventServerConfirmed = false;
const gameObservers = new Set();
const forceWaiters = new Set();
const eventWaiters = new Set();
function notify(waiters,value,error) {
  for(const waiter of [...waiters]) {
    waiters.delete(waiter);
    clearTimeout(waiter.timer);
    if(error) waiter.reject(error); else waiter.resolve(value);
  }
}
function waitFor(waiters) {
  return new Promise((resolve,reject)=>{
    const waiter={resolve,reject};
    waiter.timer=setTimeout(()=>{waiters.delete(waiter);reject(Error("Rangliste momentan nicht verfügbar"));},6000);
    waiters.add(waiter);
  });
}
function watchEvent() {
  if(stopEvent) return;
  stopEvent=onSnapshot(eventRef,{includeMetadataChanges:true},snapshot=>{
    if(!snapshot.exists()){
      if(!snapshot.metadata.fromCache) {
        currentEvent=undefined;eventServerConfirmed=false;emitStatus();
        notify(eventWaiters,undefined,Error("Event nicht verfügbar"));
      }
      return;
    }
    eventServerConfirmed=!snapshot.metadata.fromCache;
    const next=snapshot.data();
    const changed=!currentEvent||JSON.stringify(next.gameRankingsV2||{})!==JSON.stringify(currentEvent.gameRankingsV2||{});
    currentEvent=next;
    notify(eventWaiters,currentEvent);
    if(changed) emitGames();
    emitStatus();
    if(eventServerConfirmed) void flushQueue();
  },error=>{
    stopEvent=undefined;eventServerConfirmed=false;emitStatus();
    notify(eventWaiters,undefined,error);
  });
}
function watchForce() {
  if(stopForce)return;
  stopForce=onSnapshot(query(results,where("eventId","==",eventId)),{includeMetadataChanges:true},snapshot=>{
    if(snapshot.metadata.fromCache&&snapshot.empty)return;
    forceServerConfirmed=!snapshot.metadata.fromCache;
    forceDocs=snapshot.docs;
    notify(forceWaiters,forceDocs);
    emitStatus();
  },error=>{
    stopForce=undefined;forceServerConfirmed=false;emitStatus();
    notify(forceWaiters,undefined,error);
  });
}
export function warmRankings() {watchEvent();watchForce();startQueue();}
export function subscribeGameRankings(observer) {
  gameObservers.add(observer);
  if(currentEvent)observer(localGameBoards());
  watchEvent();
  return ()=>gameObservers.delete(observer);
}

function allowed(event, uid) {
  return (
    !!uid && event?.ownerUid === uid && ["Live", "Aktiv"].includes(event.status)
  );
}
export async function authorized() {
  await auth.authStateReady();
  if (!auth.currentUser) return false;
  if(currentEvent && allowed(currentEvent,auth.currentUser.uid))return true;
  watchEvent();
  try{return allowed(currentEvent??await waitFor(eventWaiters),auth.currentUser.uid);}
  catch{return false;}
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
async function readRows(mode, gender, requireServer = false) {
  watchForce();
  const docs=requireServer&&!forceServerConfirmed
    ? (await getDocsFromServer(query(results,where("eventId","==",eventId)))).docs
    : forceDocs??await waitFor(forceWaiters);
  return docs.flatMap((entry) => {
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

async function syncMeasurement({
  name,
  value,
  gender,
  mode,
  publish,
  demo,
  day=dayKey(),
  uid:queuedUid,
}) {
  const rows = publish&&!demo
    ? (await getDocsFromServer(query(results,where("eventId","==",eventId)))).docs.flatMap(entry=>{const row=entry.data();return matches(row,mode,gender)?[{ref:entry.ref,name:row.participantName||row.name||"Gast",value:Number(row.value)}]:[];})
    : await readRows(mode,gender);
  const ranking = standings(rows, name, value);
  if (!publish || demo)
    return {
      ...ranking,
      status: demo
        ? "Demo · Vergleich ohne Eintrag"
        : "Vergleich · kein öffentlicher Eintrag",
    };
  const uid = auth.currentUser?.uid;
  if (!uid || (queuedUid && uid!==queuedUid)) throw Error("Anmeldung fehlt");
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
    const update = bestUpdate(old, value, day, serverTimestamp());
    if(old?.dailyBestDay>day){delete update.dailyBestDay;delete update.dailyBestValue;delete update.dailyBestAt;}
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
  watchEvent();
  const data=currentEvent??await waitFor(eventWaiters);
  return localGameBoards();
}
async function syncGameRecord({game,mode,gender,name,value,points,uid:queuedUid}) {
  await auth.authStateReady();
  const uid=auth.currentUser?.uid;
  if(!uid || (queuedUid && uid!==queuedUid)) throw Error("Veranstalter-Anmeldung fehlt");
  return runTransaction(db,async tx=>{
    const event=(await tx.get(eventRef)).data();
    if(!allowed(event,uid)) throw Error("Event nicht verfügbar");
    const base=event.gameRankingsV2||{};
    if(!isGameRecord(base,game,mode,gender,{value,points}))return {boards:base,superseded:true};
    const boards=addGameRecord(base,game,mode,gender,{name,value,points});
    tx.update(eventRef,{gameRankingsV2:boards});
    return {boards,superseded:false};
  });
}

const outbox=createOutbox(localStorage,"dynoforce.v2.outbox."+eventId+".");
const statusObservers=new Set();
let started=false,flushing=false,lastError="",superseded=0;
function queueRows(){try{return outbox.rows();}catch{return [];}}
function ownedQueue(){return queueRows().filter(r=>r.uid===auth.currentUser?.uid);}
function localGameBoards(){
  let boards=currentEvent?.gameRankingsV2||{};
  for(const row of ownedQueue())if(row.game&&isGameRecord(boards,row.game,row.mode,row.gender,row)){
    try{boards=addGameRecord(boards,row.game,row.mode,row.gender,row);}catch{}
  }
  return boards;
}
function emitGames(){if(currentEvent)for(const cb of gameObservers)cb(localGameBoards());}
function emitStatus(){
  const status={online:navigator.onLine!==false,confirmed:eventServerConfirmed&&forceServerConfirmed,pending:queueRows().length,flushing,error:lastError,superseded};
  for(const cb of statusObservers)cb(status);
}
export function subscribeSyncStatus(cb){statusObservers.add(cb);emitStatus();return()=>statusObservers.delete(cb);}
export function pendingResults(){return ownedQueue();}
function startQueue(){
  if(started)return;started=true;
  onAuthStateChanged(auth,()=>{emitGames();emitStatus();void flushQueue();});
  window.addEventListener("online",()=>{watchEvent();watchForce();emitStatus();void flushQueue();});
  window.addEventListener("offline",()=>{eventServerConfirmed=forceServerConfirmed=false;emitStatus();});
  window.addEventListener("storage",e=>{if(e.key?.startsWith("dynoforce.v2.outbox.")){emitGames();emitStatus();}});
  setInterval(()=>{if(navigator.onLine!==false){watchEvent();watchForce();void flushQueue();}},10000);
}
async function flushQueue(){
  if(flushing||navigator.onLine===false||!auth.currentUser||!eventServerConfirmed)return;
  if(!ownedQueue().length)return;
  flushing=true;lastError="";emitStatus();
  const work=async()=>{
    for(const row of ownedQueue()){
      if(navigator.onLine===false||row.uid!==auth.currentUser?.uid)break;
      try{
        if(row.game){
          const result=await syncGameRecord(row);
          currentEvent={...currentEvent,gameRankingsV2:result.boards};
          if(result.superseded&&!gameRows(result.boards,row.game,row.mode,row.gender).some(r=>keyOf(r.name)===keyOf(row.name)&&r.value===row.value&&r.points===row.points))superseded++;
        }else await syncMeasurement(row);
        outbox.remove(row.id);
        emitGames();emitStatus();
      }catch(error){lastError=error.message||"Synchronisierung nicht möglich";break;}
    }
  };
  try{
    if(navigator.locks)await navigator.locks.request("dynoforce-event-outbox-"+eventId,{ifAvailable:true},async lock=>{if(lock)await work();});
    else await work();
  }finally{flushing=false;emitStatus();}
}
async function enqueue(request){
  await auth.authStateReady();
  const uid=auth.currentUser?.uid;
  if(!allowed(currentEvent,uid))throw Error("Veranstalter-Anmeldung oder aktives Event fehlt");
  if(request.demo||(!request.game&&!request.publish))throw Error("Kein öffentlicher Eintrag");
  if(!request.name?.trim()||!Number.isFinite(request.value)||request.value<=0)throw Error("Ungültiges Resultat");
  if(request.game&&!isGameRecord(localGameBoards(),request.game,request.mode,request.gender,request))throw Error("Kein neuer Kategorienrekord");
  outbox.add(request,uid,dayKey(),crypto.randomUUID());
  emitGames();emitStatus();
  void flushQueue();
}
export async function measurement(request){
  const {name,value,gender,mode,publish,demo}=request;
  let rows=[];
  try{
    // Never wait for a server roundtrip to show a locally saved result.
    if(forceDocs)rows=await readRows(mode,gender);
  }catch{}
  for(const row of ownedQueue())if(!row.game&&row.mode===mode&&row.gender===gender){
    rows=standings(rows,row.name,row.value).rows;
  }
  const ranking=standings(rows,name,value);
  if(!publish||demo)return {...ranking,status:demo?"Demo · kein Eintrag":"Vergleich · kein öffentlicher Eintrag"};
  await enqueue(request);
  return {...ranking,status:"Lokal gespeichert · Synchronisierung ausstehend"};
}
export async function saveGameRecord(request){
  await enqueue(request);
  return localGameBoards();
}

// Verify fresh credentials separately so failed attempts cannot replace the event session.
export async function androidLogin(email,password,stillOpen) {
  const app=initializeApp(auth.app.options,"settings-"+crypto.randomUUID());
  try {
    const temporary=initializeAuth(app,{persistence:inMemoryPersistence});
    const {user}=await signInWithEmailAndPassword(temporary,email,password);
    const event=await getDocFromServer(eventRef);
    if(!stillOpen() || !allowed(event.data(),user.uid))return false;
    await updateCurrentUser(auth,user);
    return stillOpen() && auth.currentUser?.uid===user.uid;
  } finally {
    await deleteApp(app);
  }
}
export async function androidLogout() {
  if(ownedQueue().length)throw Error("Bitte zuerst alle Resultate synchronisieren.");
  await signOut(auth);
}
