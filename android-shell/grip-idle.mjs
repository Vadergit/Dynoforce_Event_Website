const IDLE_MS = 15 * 60_000;

// One timer per BLE connection, independent of kiosk navigation and game timeouts.
export function watchGripIdle(target, powerOff) {
  const events = ["pointerdown", "keydown", "input", "wheel"];
  let timer, lastForce = 0;

  function reset() {
    clearTimeout(timer);
    timer = setTimeout(shutdown, IDLE_MS);
  }

  function shutdown() {
    // A successful shutdown drops the connection and disposes this timer.
    // Retry if the write fails or the grip stays connected.
    timer = setTimeout(shutdown, 60_000);
    powerOff().catch(() => {});
  }

  for (const event of events) target.addEventListener(event, reset, {capture: true});
  reset();
  return {
    sample(kg) {
      // Ignore an unchanged load and sensor noise, including near zero.
      if (Math.abs(kg - lastForce) <= 0.6) return;
      if (Math.max(Math.abs(kg), Math.abs(lastForce)) > 0.8) reset();
      lastForce = kg;
    },
    dispose() {
      clearTimeout(timer);
      for (const event of events) target.removeEventListener(event, reset, {capture: true});
    },
  };
}
