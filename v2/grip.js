// Same state packets and sign convention as app/main.js.
const service = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const state = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";

export async function connect(onSample, onLoss, options) {
  if(window.DynoAndroid) return window.DynoAndroid.connect(onSample,onLoss,options);
  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: [service] }],
  });
  let stream, watchdog;
  function receive({ target }) {
    const data = target.value;
    if (data.byteLength < 20) return;
    const kg = -data.getFloat32(4, true);
    if (!Number.isFinite(kg) || Math.abs(kg) > 1000) return;
    clearTimeout(watchdog);
    watchdog = setTimeout(disconnect, 3500);
    onSample(kg);
  }
  function disconnect() {
    clearTimeout(watchdog);
    stream?.removeEventListener("characteristicvaluechanged", receive);
    device.removeEventListener("gattserverdisconnected", disconnect);
    device.gatt.disconnect();
    onLoss();
  }
  try {
    const server = await device.gatt.connect();
    const primary = await server.getPrimaryService(service);
    stream = await primary.getCharacteristic(state);
    stream.addEventListener("characteristicvaluechanged", receive);
    device.addEventListener("gattserverdisconnected", disconnect);
    watchdog = setTimeout(disconnect, 5000);
    await stream.startNotifications();
    return disconnect;
  } catch (error) {
    disconnect();
    throw error;
  }
}
