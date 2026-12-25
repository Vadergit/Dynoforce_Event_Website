import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

// Exercise the packaged UI without contacting Firebase or a real grip.
const server = await preview({
  configFile: false, build: { outDir: "www" },
  preview: { host: "127.0.0.1", port: 0 }
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const origin = server.resolvedUrls.local[0];
  await page.route("**/*", route => route.request().url().startsWith(origin)
    ? route.continue() : route.abort());
  await page.addInitScript(() => {
    window.DynoAndroid = {
      hasRemembered: () => true,
      scanKnown: async () => null,
      connect: async (sample, lost) => {
        window.sendForce = sample;
        window.loseGrip = lost;
        return async () => lost(true);
      }
    };
  });
  await page.goto(origin + "v2/index.html");
  const help = page.locator("dialog[open] #powerHelp");
  async function checkQuietHome() {
    await page.waitForSelector(".home");
    assert.equal(await page.locator("dialog[open], #grip-help").count(), 0);
  }
  await checkQuietHome();
  await page.click("#ranking");
  await page.waitForSelector(".rankings-page");
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await page.click("#home");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[1333,800], [1100,660]]) {
    await page.setViewportSize({width, height});
    assert.ok(await page.evaluate(() => document.body.scrollHeight <= innerHeight), "Home overflow at " + width);
  }
  for (const [action, destination] of [["#play", ".games"], ["#measure", ".prepare"]]) {
    await page.click(action);
    await help.locator("svg").waitFor();
    assert.match(await help.innerText(), /Einschaltknopf.*USB-Anschluss/s);
    assert.equal(await page.innerText("#pair"), "Bluetooth verbinden");
    await page.click("#pair");
    await page.waitForSelector(destination);
    await page.click("#home");
    // Neither an idle shutdown nor a dropped link should interrupt the home screen.
    await page.evaluate(poweredOff => window.loseGrip(poweredOff), action === "#play");
    await checkQuietHome();
  }
  await page.click("#play");
  await page.click("#close");
  await checkQuietHome();
  await page.click("#connect");
  await page.click("#pair");
  await page.waitForSelector("#connect.connected");
  assert.ok(await page.isVisible(".home"), "Cancelled action resumed");
  await page.click("#play");
  const overlay = page.locator(".event-game-overlay-message");
  const warning = overlay.locator(".direction-warning");
  for (const game of ["flappy", "squirrel", "pong"]) {
    for (const [mode, sign, instruction] of [["pull", 1, "ziehen"], ["push", -1, "drücken"]]) {
      await page.click("#" + game);
      await page.click("#" + mode);
      await page.evaluate(n => window.sendForce(-3 * n), sign);
      await warning.waitFor();
      assert.equal(await warning.innerText(), "Achtung, bitte " + instruction + "!");
      assert.ok(await overlay.locator(".event-game-force-ready-zone").isVisible());
      assert.ok(await overlay.locator("#eventGameOverlayTitle").isHidden());
      for (const value of [2 * sign, -0.3 * sign, 0]) {
        await page.evaluate(n => window.sendForce(n), value);
        assert.ok(await warning.isHidden());
        assert.ok(await overlay.locator("#eventGameOverlayTitle").isVisible());
      }
      const preset = mode === "pull" ? 5 : 30;
      await page.click('[data-game-preset="' + preset + '"]');
      await page.evaluate(n => window.sendForce(n), sign * preset * 0.8);
      await overlay.getByText("Zu viel Kraft!", { exact: true }).waitFor();
      assert.match(await overlay.locator("#eventGameOverlayText").innerText(), /langsam nach.*grünen Bereich/);
      assert.ok(await overlay.locator(".event-game-force-ready-zone").isVisible());
      await page.evaluate(n => window.sendForce(n), sign * preset * 0.5);
      await page.waitForSelector(".playing.running");
      await page.evaluate(n => window.sendForce(-3 * n), sign);
      const liveWarning = page.locator(".playing.running .force-panel .direction-warning");
      await liveWarning.waitFor();
      assert.equal(await liveWarning.innerText(), "Achtung, bitte " + instruction + "!");
      await page.evaluate(n => window.sendForce(3 * n), sign);
      assert.ok(await liveWarning.isHidden());
      await page.evaluate(() => window.sendForce(0));
      await page.click("#leave");
    }
  }
  await page.evaluate(() => window.loseGrip(false));
  await help.locator("svg").waitFor();
  await page.click("#close");
  await page.click("#home");
  for (const [mode, sign, instruction] of [["pull", 1, "ziehen"], ["push", -1, "drücken"]]) {
    await page.click("#measure");
    if (await page.isVisible("#pair")) await page.click("#pair");
    await page.fill("#name", "Test");
    await page.check('[name=gender][value=female]');
    await page.check(".check input");
    await page.click("#next", { timeout: 7000 });
    await page.click("#" + mode);
    await page.waitForSelector(".live", { timeout: 6000 });
    await page.evaluate(n => window.sendForce(-1.5 * n), sign);
    await page.waitForSelector("#tip.wrong-force");
    assert.equal(await page.innerText("#tip"), "Achtung, bitte " + instruction + "!");
    await page.evaluate(n => window.sendForce(3 * n), sign);
    await page.waitForSelector("#tip:not(.wrong-force)");
    await page.click("#cancel");
    await page.evaluate(() => window.sendForce(0));
  }
  assert.deepEqual(errors, []);
  console.log("Connection help, shutdown, cancellation, loss and game start guidance passed");
} finally {
  await browser?.close();
  await server.close();
}
