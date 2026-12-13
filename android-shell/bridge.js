import { parseGripForce } from "../v2/grip-packet.js";
import { BleClient } from "@capacitor-community/bluetooth-le";
import { Capacitor, registerPlugin } from "@capacitor/core";
const Device = registerPlugin("EventDevice");
const SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const STATE = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
const KEY = "dynoforce.event.nativeGrip";
let initialized;
function init() {
  return initialized ||= BleClient.initialize({androidNeverForLocation:true}).catch(e=>{initialized=null;throw e;});
}
async function connect(onSample,onLoss,{remembered=false}={}) {
  await init();
  if(!await BleClient.isEnabled())throw Error("Bluetooth deaktiviert");
  const previous=localStorage.getItem(KEY);
  const id=remembered?previous:(await BleClient.requestDevice({services:[SERVICE]})).deviceId;
  if(!id)throw Object.assign(Error("Kein gespeicherter Griff"),{name:"NotFoundError"});
  let closed=false,watchdog,connected=false;
  const finish=(notify=true)=>{
    if(closed)return;
    closed=true;clearTimeout(watchdog);
    void BleClient.disconnect(id).catch(()=>{});
    if(notify)onLoss();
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
      onSample(kg);
    });
    if(closed)throw Error("Verbindung getrennt");
    watchdog=setTimeout(()=>finish(),5000);
    localStorage.setItem(KEY,id);
    return ()=>{localStorage.removeItem(KEY);finish();};
  } catch(error) {
    closed=true;clearTimeout(watchdog);
    if(connected)await BleClient.disconnect(id).catch(()=>{});
    throw error;
  }
}
if(Capacitor.isNativePlatform()) {
  window.DynoAndroid={
    connect,hasRemembered:()=>!!localStorage.getItem(KEY),
    version:__APP_VERSION__,
    setFullscreen:enabled=>Device.setFullscreen({enabled}),
    setKiosk:enabled=>Device.setKiosk({enabled}),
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
