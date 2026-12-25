import { watchGripIdle } from "./grip-idle.mjs";
import { parseGripForce } from "../v2/grip-packet.js";
import { BleClient } from "@capacitor-community/bluetooth-le";
import { Capacitor, registerPlugin } from "@capacitor/core";
const Device = registerPlugin("EventDevice");
const SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const STATE = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
const COMMAND = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
const POWER_OFF = 0x0d;
const KEY = "dynoforce.event.nativeGrip";
const HISTORY = KEY + ".history";
function knownGrips(){
  let ids;
  try { ids=JSON.parse(localStorage.getItem(HISTORY)); } catch {}
  // Include the single ID stored by earlier versions.
  return new Set([localStorage.getItem(KEY),...(Array.isArray(ids)?ids:[])]
    .filter(id=>typeof id==="string" && id.length));
}
let initialized;
function init() {
  return initialized ||= BleClient.initialize({androidNeverForLocation:true}).catch(e=>{initialized=null;throw e;});
}
// Some grips omit the service UUID in advertisements. Match only saved IDs.
async function scanKnown(signal) {
  const known=knownGrips();
  if(!known.size || signal.aborted)return;
  await init();
  if(!await BleClient.isEnabled() || signal.aborted)return;
  let resolve;
  const found=new Promise(done=>{resolve=done;});
  const cancel=()=>resolve(null);
  signal.addEventListener("abort",cancel);
  // Periodically renew the scanner in case Android silently stopped it.
  const timer=setTimeout(cancel,60000);
  try {
    await BleClient.requestLEScan({allowDuplicates:false},({device})=>{
      if(known.has(device.deviceId))resolve(device.deviceId);
    });
    return await found;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort",cancel);
    await BleClient.stopLEScan().catch(()=>{});
  }
}
async function connect(onSample,onLoss,{remembered=false}={}) {
  await init();
  if(!await BleClient.isEnabled())throw Error("Bluetooth deaktiviert");
  if(remembered && !knownGrips().has(remembered))throw Error("Unbekannter Griff");
  const id=remembered || (await BleClient.requestDevice({services:[SERVICE]})).deviceId;
  if(!id)throw Object.assign(Error("Kein gespeicherter Griff"),{name:"NotFoundError"});
  let closed=false,watchdog,connected=false;
  let poweringOff=false, idle;
  const finish=()=>{
    if(closed)return;
    closed=true;clearTimeout(watchdog);
    idle?.dispose();
    if(!poweringOff)void BleClient.disconnect(id).catch(()=>{});
    onLoss(poweringOff);
  };
  try {
    await BleClient.connect(id,()=>finish(),{timeout:10000});
    connected=true;
    // Same 20-byte little-endian state packet as DynoForce React Native.
    await BleClient.startNotifications(id,SERVICE,STATE,data=>{
      if(closed)return;
      const kg=parseGripForce(data);
      if(kg===null)return;
      clearTimeout(watchdog);watchdog=setTimeout(()=>finish(),3500);
      idle?.sample(kg);
      onSample(kg);
    });
    if(closed)throw Error("Verbindung getrennt");
    watchdog=setTimeout(()=>finish(),5000);
    localStorage.setItem(HISTORY,JSON.stringify([...knownGrips().add(id)]));
    localStorage.setItem(KEY,id);
    const powerOff=async ()=>{
      if(closed || poweringOff)return;
      poweringOff=true;
      try {
        // The grip drops the link itself. Keep its ID for the next power cycle.
        await BleClient.write(id,SERVICE,COMMAND,new DataView(Uint8Array.of(POWER_OFF).buffer));
        if(!closed)setTimeout(()=>{poweringOff=false;},5000);
      } catch(error) {
        poweringOff=false;
        if(!closed)throw error;
      }
    };
    idle=watchGripIdle(document,powerOff);
    return powerOff;
  } catch(error) {
    closed=true;clearTimeout(watchdog);
    idle?.dispose();
    if(connected)await BleClient.disconnect(id).catch(()=>{});
    throw error;
  }
}
if(Capacitor.isNativePlatform()) {
  window.DynoAndroid={
    connect,scanKnown,hasRemembered:()=>knownGrips().size>0,
    version:__APP_VERSION__,
    setKiosk:enabled=>Device.setKiosk({enabled}),
    openPowerSchedule:()=>Device.openPowerSchedule(),
    openUpdates:()=>Device.openUpdates(),
    printHtml:html=>Device.printHtml({html}),
    assetRoot:new URL("../1v1-assets/",location.href).href,
    async checkUpdate(){
      const response=await fetch("https://api.github.com/repos/Vadergit/Dynoforce_Event_Website/releases?per_page=100",{cache:"no-store"});
      if(!response.ok)throw Error("Keine Veröffentlichung verfügbar");
      const releases=await response.json();
      const codes=releases.filter(r=>!r.draft&&!r.prerelease).map(r=>/^android-v(\d+)$/.exec(r.tag_name)).filter(Boolean).map(m=>Number(m[1]));
      const latest=Math.max(0,...codes);
      return {available:latest>Number(__APP_VERSION__),tag:"android-v"+latest};
    }
  };
}
