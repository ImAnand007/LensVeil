import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const base = process.env.LENSVEIL_URL ?? "http://127.0.0.1:3100";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw Error("Use a loopback test URL");
const args = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];
async function open(t, { mobile = false, webgl = true, slow = false } = {}) {
  const browser = await chromium.launch({
    channel: process.env.LENSVEIL_BROWSER || "chrome",
    headless: true, args: webgl ? args : [...args, "--disable-webgl"],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    hasTouch: mobile, isMobile: mobile, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(slow ? 50000 : 20000);
  const errors = [];
  page.on("console", m => { if (m.type() === "error" && /hydrat|THREE\.WebGLProgram|Shader Error/i.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  t.after(() => assert.deepEqual(errors, []));
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: 150, downloadThroughput: 375000, uploadThroughput: 125000,
    });
  }
  return page;
}
const button = (page, name) => page.getByRole("button", {name, exact: true});
const click = (page, name) => button(page, name).click();
const visible = (page, name) => button(page, name).waitFor({state:"visible"});

const simulation = base + "/?person=p1&people=50&veil=1";
const everyPhoto = Array.from({length:27}, (_, i) => resolve("tests/fixtures/photos/" + String(i + 1).padStart(2, "0") + ".webp"));
const tile = page => page.locator("article .tile");

test("profile matches, filters, search, preview and guest link round trip", async t => {
  const page = await open(t);
  await page.goto(simulation);
  await click(page, "My photos (4)");
  assert.equal(await tile(page).count(), 4);
  await click(page, "All photos (54)");
  const search = page.getByLabel("Search photos");
  await search.fill("Solo - Person 37");
  assert.equal(await tile(page).count(), 1);
  await search.fill("");
  const veil = page.getByRole("switch");
  await veil.click();
  await visible(page,"Veiled (0)");
  await veil.click();
  await click(page,"Share");
  const link = await page.locator("input[readonly]").inputValue();
  assert.equal(new URL(link).searchParams.get("person"), "guest");
  await page.goto(link);
  await visible(page,"Switch profile, Unverified Guest");
  await visible(page,"Veiled (54)");
  await click(page,"Groups (4)");
  await tile(page).first().click();
  assert.ok(await button(page,"Download PNG").isDisabled());
  assert.equal(await page.getByLabel("Preview dissolve").count(), 0);
  await click(page,"Close studio viewer");
  await page.goto(base + "/?people=500&group=120&veil=1");
  await visible(page,"Veiled (504)");
  await visible(page,"All photos (504)");
});

test("mobile gallery works without WebGL on a throttled connection", async t => {
  const page = await open(t,{mobile:true, webgl:false, slow:true});
  const start = Date.now();
  await page.goto(base + "/?person=p2&people=50&veil=1",{waitUntil:"domcontentloaded"});
  await visible(page, "My photos (5)");
  t.diagnostic("Gallery interactive in " + (Date.now() - start) + " ms at 3 Mbps / 150 ms");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await button(page, "3D Spatial Wall").isDisabled());
  await click(page, "Groups (4)");
  await tile(page).first().click();
  assert.equal(await page.locator(".studio .tags button").count(),2);
  await click(page, "Close studio viewer");
  await click(page, "Portraits (50)");
  await tile(page).nth(1).click();
  await visible(page, "Close studio viewer");
  await click(page, "Close studio viewer");
});

test("camera starts, produces a frame and stops on close using a synthetic stream", async t => {
  const page = await open(t, {webgl:false});
  await page.goto(base);
  await upload(page, everyPhoto[0]);
  await click(page,"Find my photos");
  await click(page,"Use camera");
  await page.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  const track = await page.locator("video").evaluateHandle(v => v.srcObject.getVideoTracks()[0]);
  await click(page,"Capture");
  await page.getByRole("alert").filter({hasText:/No face found/}).waitFor({timeout:60000});
  assert.equal(await track.evaluate(track => track.readyState), "ended");
  await click(page,"Use camera");
  await page.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  const next = await page.locator("video").evaluateHandle(v => v.srcObject.getVideoTracks()[0]);
  await click(page,"Close modal");
  await page.waitForFunction(track => track.readyState === "ended", next);
});

test("the HTML entry explains how to reach the live gallery", async t => {
  const page = await open(t);
  await page.goto(pathToFileURL(resolve("lensveil-static.html")).href);
  assert.match(await page.locator("body").innerText(), /LensVeil/);
  assert.equal(await page.locator("a").first().getAttribute("href"),"http://127.0.0.1:3100/");
});

test("reselecting a profile keeps results and legacy links default to guest", async t => {
  const page = await open(t);
  await page.goto(simulation);
  await visible(page,"My photos (4)");
  await click(page,"Switch profile, Person 1 (You)");
  await page.getByRole("dialog").getByRole("button", {name:/Person 1 \(You\)/}).click();
  await visible(page,"My photos (4)");
  for (const link of ["/?veil=1&people=50", "/?person=p900&people=50&veil=1"]) {
    await page.goto(base + link);
    await visible(page,"Switch profile, Unverified Guest");
    await visible(page,"Veiled (54)");
  }
});

test("a local image stays in the browser and survives a reload", async t => {
  const page = await open(t);
  await page.goto(simulation);
  await visible(page,"My photos (4)");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#607de9";
    ctx.fillRect(0, 0, 300, 150);
    return canvas.toDataURL().split(",")[1];
  });
  await click(page,"Upload");
  await page.locator('input[type=file][multiple]').setInputFiles({
    name:"test-pattern.png", mimeType:"image/png", buffer:Buffer.from(png,"base64"),
  });
  await click(page,"Add to gallery");
  await page.getByText(/Added 1 local photo/).waitFor();

  await visible(page,"All photos (1)");
  await visible(page,"My photos (0)");
  assert.equal(await tile(page).count(), 1);
  const source = await page.getByAltText("test-pattern").getAttribute("src");
  assert.ok(source.startsWith("blob:"));
  await page.getByText("Saved in this browser", {exact: true}).waitFor();
  await page.reload();
  await visible(page,"All photos (1)");
  await page.getByAltText("test-pattern").waitFor();
});

test("desktop shader, 3D wall, pagination and theme toggle", async t => {
  const page = await open(t);
  await page.goto(simulation);
  await visible(page,"My photos (4)");
  await tile(page).first().click();
  await click(page,"Veil preview");
  await page.getByLabel("Preview dissolve").press("End");
  await page.locator(".print canvas").waitFor({state:"visible"});
  await click(page,"Close studio viewer");
  await click(page,"Toggle light and dark theme");
  await page.locator("html.light").waitFor({state:"attached"});
  await click(page,"Load more");
  assert.equal(await page.locator("article").count(),48);
  await click(page,"3D Spatial Wall");
  await page.locator(".wall canvas").waitFor({state:"visible"});
  await click(page,"Next wall");
  await page.getByText("13–24 of 54").waitFor();
  await click(page,"Photo grid");
  assert.equal(await page.locator("article").count(),48);
});

test("film grain changes the studio PNG export and reset restores it", async t => {
  const page = await open(t, {webgl:false});
  await page.goto(simulation);
  await visible(page,"My photos (4)");
  await page.locator("article").first().click();
  await click(page,"Retouch");
  const frame = async () => {
    const pending = page.waitForEvent("download");
    await click(page,"Download PNG");
    const download = await pending;
    assert.equal(download.suggestedFilename(), "solo-p1-lensveil.png");
    const chunks = [];
    for await (const part of await download.createReadStream()) chunks.push(part);
    return Buffer.concat(chunks);
  };
  const preview = page.locator("canvas[aria-label]");
  const pixels = () => preview.evaluate(c => Array.from(c.getContext("2d").getImageData(100,100,16,16).data).join(","));
  await page.waitForFunction(() => document.querySelector("canvas[aria-label]")?.width === 720);
  const baseline = await pixels();
  const first = await frame();
  assert.equal(first.toString("ascii",1,4),"PNG");
  await page.getByRole("slider",{name:/Film grain/}).press("End");
  assert.ok(!(await frame()).equals(first), "Grain must affect exported pixels");
  assert.ok((await pixels()) !== baseline, "Grain must affect preview pixels");
  await click(page,"Reset retouch");
  assert.ok((await frame()).equals(first));
  assert.ok((await pixels()) === baseline, "Reset must restore the original preview");
});


test("album, keyboard controls, slideshow, profile search and persistent favorites", async t => {
  const page = await open(t);
  await page.goto(base);
  await upload(page, everyPhoto);
  await visible(page,"My photos (0)");
  assert.equal(await tile(page).count(),27);
  assert.equal(await page.locator("article.veiled").count(),0);
  await page.evaluate(() => Promise.all([...document.querySelectorAll("main img")].map(i => { i.loading = "eager"; return i.decode(); })));
  for (const width of [320,375,420,735,768,861,960,1024,1150,1440]) {
    await page.setViewportSize({ width, height: 840 });
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), "Overflow at " + width);
    assert.ok(await page.locator(".filter-tabs").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Tabs at " + width);
  }
  await tile(page).first().click();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("heading", {name:"02", exact:true}).waitFor();
  await page.getByRole("dialog").getByRole("button", {name:"Add to favorites"}).click();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({state:"hidden"});
  assert.ok(await tile(page).first().evaluate(b => b === document.activeElement));
  await page.reload();
  await click(page,"Favorites");
  await visible(page,"All photos (1)");
  await click(page,"Gallery");
  await click(page,"Slideshow");
  await click(page,"Pause");
  await click(page,"Next photo");
  await page.getByText(/02 · 2/).waitFor();
  await page.keyboard.press("Escape");
  await click(page,"Find my photos");
  assert.equal(await page.getByLabel("Upload selfie").count(), 1);
});

test("a custom person can be tagged in a multi-photo upload and an invalid file is rejected", async t => {
  const page = await open(t, { mobile: true });
  await page.goto(base);
  await click(page, "People");
  await click(page, "Add person");
  await page.getByPlaceholder("Full name").fill("Photo tester");
  await page.getByRole("dialog").getByRole("button", {name:"Add person"}).click();
  await visible(page,"Switch profile, Photo tester");
  await click(page,"Upload");
  const input = page.locator("input[type=file]");
  await input.setInputFiles({name:"bad.png",mimeType:"image/png",buffer:Buffer.from("invalid")});
  await click(page, "Add to gallery");
  await page.getByRole("dialog").getByRole("alert").waitFor();
  await input.setInputFiles([resolve("tests/fixtures/photos/03.webp"),resolve("tests/fixtures/photos/07.webp")]);
  await click(page,"Photo tester");
  await click(page,"Add to gallery");
  await click(page,"My photos (2)");
  assert.equal(await tile(page).count(),2);
  await tile(page).first().click();
  assert.equal(await page.locator(".studio .tags button").count(),1);
});

async function addPerson(page, name) {
  await click(page, "People");
  await click(page, "Add person");
  await page.getByPlaceholder("Full name").fill(name);
  await page.getByRole("dialog").getByRole("button", {name:"Add person"}).click();
  await visible(page, "Switch profile, " + name);
}

test("a person under the cover filters the album and a second tap restores it", async t => {
  const page = await open(t, { mobile: true });
  // Someone else's photo stays veiled in the viewer.
  await page.goto(simulation);
  await visible(page, "My photos (4)");
  await tile(page).first().click();
  await click(page, "Go to photo 2");
  await page.getByRole("heading", {name:"Photo veiled"}).waitFor();
  await page.goto(base);
  await addPerson(page, "Cover tester");
  await click(page, "Upload");
  await page.locator("input[type=file][multiple]").setInputFiles(["03", "07"].map(id => resolve("tests/fixtures/photos/" + id + ".webp")));
  await click(page, "Cover tester");
  await click(page, "Add to gallery");
  await upload(page, resolve("tests/fixtures/photos/05.webp"));
  const face = button(page, "Show photos of Cover tester");
  await face.click();
  assert.equal(await tile(page).count(), 2);
  assert.equal(await face.getAttribute("aria-pressed"), "true");
  await page.waitForFunction(() => document.querySelector("article").getBoundingClientRect().top < innerHeight);
  await face.click();
  assert.equal(await tile(page).count(), 3);
});

test("the gallery starts empty, and people search finds the ones you add", async t => {
  const page = await open(t);
  await page.goto(base);
  await visible(page, "Upload photos");
  assert.equal(await page.locator("img, .face, .toolbar").count(), 0);
  assert.equal(await button(page, "Share").count(), 0);
  for (const width of [320, 735, 1440]) {
    await page.setViewportSize({ width, height: 840 });
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), "Overflow at " + width);
  }
  await click(page, "Favorites");
  await page.getByText("No favorites yet").waitFor();
  await click(page, "Show all photos");
  await click(page, "Upload photos");
  await visible(page, "Add to gallery");
  await click(page, "Close modal");
  await click(page, "Switch profile, Unverified Guest");
  assert.equal(await page.locator(".person").count(), 0);
  await click(page, "Close modal");
  await click(page, "People");
  assert.equal(await page.locator(".person").count(), 0);
  await addPerson(page, "First tester");
  await addPerson(page, "Second tester");
  await click(page, "People");
  await page.getByLabel("Search people").fill("first");
  assert.equal(await page.locator(".person").count(), 1);
});

async function upload(page, files) {
  await click(page, "Upload");
  await page.locator("input[type=file][multiple]").setInputFiles(files);
  await click(page, "Add to gallery");
  await page.getByRole("dialog").waitFor({state:"hidden"});
}

async function exportGallery(page) {
  await click(page, "Export");
  assert.equal(await page.getByLabel("Gallery link").count(), 0);
  const pending = page.waitForEvent("download");
  await click(page, "Export gallery metadata");
  const chunks = [];
  for await (const part of await (await pending).createReadStream()) chunks.push(part);
  return JSON.parse(Buffer.concat(chunks).toString());
}

test("personal uploads keep subsequent batches and export only local metadata", async t => {
  const page = await open(t, {mobile: true});
  await page.goto(base);
  await upload(page, resolve("tests/fixtures/photos/05.webp"));
  await visible(page, "Open 05");
  await visible(page, "All photos (1)");
  await upload(page, resolve("tests/fixtures/photos/07.webp"));
  await visible(page, "All photos (2)");
  await click(page, "Filters and settings");
  await click(page, "Visible (2)");
  assert.equal(await tile(page).count(), 2);
  await click(page, "People");
  assert.equal(await page.locator(".person").count(), 0);
  await click(page, "Gallery");
  const manifest = await exportGallery(page);
  assert.deepEqual(manifest.people, []);
  assert.deepEqual(manifest.portraits.map(p => p.title), ["07", "05"]);
});

test("local recognition checks all faces in groups, ignores scenery and keeps the selfie out of uploads", async t => {
  const page = await open(t, {webgl:false});
  page.setDefaultTimeout(60000);
  const models = new Set();
  const unexpected = [];
  page.on("request", req => {
    const url = new URL(req.url());
    if (!url.protocol.startsWith("http")) return;
    if (url.origin !== base || req.method() !== "GET") unexpected.push(req.url());
    if (url.pathname.startsWith("/face-models/") && url.pathname.endsWith(".bin")) models.add(url.pathname);
  });
  await page.goto(base);
  // Use the bundled fictional portraits to exercise the actual models in Chrome.
  const sources = Object.fromEntries(await Promise.all(["10", "01", "12"].map(async id =>
    [id, "data:image/webp;base64," + (await readFile(resolve("tests/fixtures/photos/" + id + ".webp"))).toString("base64")])));
  const { pair, crop } = await page.evaluate(async sources => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const jpeg = () => canvas.toDataURL("image/jpeg", 0.91).split(",")[1];
    const load = async id => {
      const img = new Image();
      img.src = sources[id];
      await img.decode();
      return img;
    };
    canvas.width = 1648;
    canvas.height = 824;
    ctx.drawImage(await load("10"), 0, 0, 824, 824);
    ctx.drawImage(await load("01"), 824, 0, 824, 824);
    const pair = jpeg();
    canvas.width = canvas.height = 320;
    ctx.drawImage(await load("12"), 175, 104, 94, 94, 0, 0, 320, 320);
    return {pair, crop: jpeg()};
  }, sources);
  const group = {name:"pair.jpg", mimeType:"image/jpeg", buffer:Buffer.from(pair, "base64")};
  const photo = async (name, id) => ({name:name + ".webp", mimeType:"image/webp",
    buffer:await readFile(resolve("tests/fixtures/photos/" + id + ".webp"))});
  await upload(page, [await photo("other", "05"), await photo("solo", "01"), group,
    await photo("scenery", "04"), await photo("friends", "12")]);
  assert.equal(models.size, 0);
  await click(page, "Find my photos");
  const input = page.getByLabel("Upload selfie");
  await input.setInputFiles(resolve("tests/fixtures/photos/04.webp"));
  await page.getByRole("alert").filter({hasText:/No face found/}).waitFor();
  await input.setInputFiles(group);
  await page.getByRole("alert").filter({hasText:/Several faces/}).waitFor();
  await input.setInputFiles(resolve("tests/fixtures/photos/01.webp"));
  await page.getByText("2 matches for your selfie").waitFor();
  assert.equal(models.size, 3);
  await visible(page, "All photos (5)");
  await visible(page, "Groups (2)");
  const titles = () => tile(page).evaluateAll(els => els.map(el => el.ariaLabel).sort());
  assert.deepEqual(await titles(), ["Open pair", "Open solo"]);
  const rows = await tile(page).evaluateAll(els => els.map(el => el.getBoundingClientRect().top));
  assert.equal(rows[0], rows[1], "The portrait and group should fit side by side on desktop");
  await click(page, "Change");
  await input.setInputFiles({name:"selfie.jpg", mimeType:"image/jpeg", buffer:Buffer.from(crop, "base64")});
  await page.getByText("1 match for your selfie").waitFor();
  assert.deepEqual(await titles(), ["Open friends"]);
  await upload(page, [await photo("another group", "12"), await photo("another landscape", "04")]);
  await page.getByText("2 matches for your selfie").waitFor();
  assert.deepEqual(await titles(), ["Open another group", "Open friends"]);
  await click(page, "Clear search");
  assert.equal(await tile(page).count(), 7);
  const manifest = await exportGallery(page);
  assert.equal(manifest.totalPortraits, 7);
  assert.doesNotMatch(JSON.stringify(manifest), /"faces"|"descriptor"|"embedding"|blob:|selfie/i);
  assert.deepEqual(unexpected, []);
});

const savedRecords = page => page.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open("lensveil");
  request.onsuccess = () => {
    const tx = request.result.transaction(["photos", "people"]);
    const photos = tx.objectStore("photos").getAll();
    const people = tx.objectStore("people").getAll();
    tx.oncomplete = () => {
      request.result.close();
      resolve({ photos: photos.result.map(p => ({ ...p, blob: p.blob.size })), people: people.result });
    };
  };
}));

test("saved uploads keep order, tags, edits and favorites, and can be removed or cleared", async t => {
  const page = await open(t);
  page.on("dialog", dialog => dialog.accept());
  await page.goto(base);
  await click(page, "People");
  await click(page, "Add person");
  await page.getByPlaceholder("Full name").fill("Saved tester");
  await page.getByRole("dialog").getByRole("button", {name:"Add person"}).click();
  await click(page, "Upload");
  await page.locator("input[type=file][multiple]").setInputFiles(["05", "07"].map(id => resolve("tests/fixtures/photos/" + id + ".webp")));
  await click(page, "Saved tester");
  await click(page, "Add to gallery");
  await upload(page, resolve("tests/fixtures/photos/01.webp"));
  await click(page, "Open 05");
  await page.getByRole("dialog").getByRole("button", {name:"Add to favorites"}).click();
  await page.getByRole("slider", {name:"Exposure"}).press("End");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  await page.reload();
  const titles = () => tile(page).evaluateAll(els => els.map(el => el.ariaLabel));
  await visible(page, "All photos (3)");
  assert.deepEqual(await titles(), ["Open 01", "Open 05", "Open 07"]);
  await click(page, "Show photos of Saved tester");
  await visible(page, "My photos (2)");
  await click(page, "Open 05");
  assert.equal(await page.getByRole("slider", {name:"Exposure"}).inputValue(), "30");
  await page.getByRole("dialog").getByRole("button", {name:"Remove from favorites"}).waitFor();
  await click(page, "Remove photo");
  await page.getByText("Photo removed.").waitFor();
  await page.reload();
  await visible(page, "All photos (2)");
  await click(page, "Filters and settings");
  await click(page, "Clear my photos");
  await page.getByText("Your photos and people were cleared from this browser.").waitFor();
  await visible(page, "Upload photos");
  assert.deepEqual(await savedRecords(page), { photos: [], people: [] });
  await page.reload();
  await visible(page, "Upload photos");
  assert.equal(await page.locator("html").getAttribute("data-restoring"), null);
});

test("face data and selfies are never saved, and a blocked save is reported", async t => {
  const page = await open(t, {webgl:false});
  page.setDefaultTimeout(60000);
  await page.goto(base);
  await upload(page, resolve("tests/fixtures/photos/01.webp"));
  await click(page, "Find my photos");
  await page.getByLabel("Upload selfie").setInputFiles(resolve("tests/fixtures/photos/01.webp"));
  await page.getByText("1 match for your selfie").waitFor();
  await page.waitForTimeout(600);
  const saved = await savedRecords(page);
  assert.equal(saved.photos.length, 1);
  assert.ok(saved.photos[0].blob > 1000);
  assert.ok(!("faces" in saved.photos[0]));
  assert.ok(Object.values(saved.photos[0]).every(value => !ArrayBuffer.isView(value)));

  await page.evaluate(() => { IDBObjectStore.prototype.add = () => { throw new DOMException("Full", "QuotaExceededError"); }; });
  await upload(page, resolve("tests/fixtures/photos/05.webp"));
  await page.getByText("Not saved", {exact: true}).waitFor();
  await page.getByText(/could not save your latest changes/).waitFor();
  await visible(page, "All photos (2)");
});

test("iPhone HEIC photos upload upright, match a HEIC selfie and stay saved", async t => {
  const page = await open(t);
  page.setDefaultTimeout(45000);
  const outside = [];
  page.on("request", req => { if (req.url().startsWith("http") && new URL(req.url()).origin !== base) outside.push(req.url()); });
  await page.goto(base);
  // Windows reports no file type for HEIC, so the header has to identify it.
  const heic = async name => ({ name, mimeType: "", buffer: await readFile(resolve("tests/fixtures/" + name)) });
  const webp = async id => ({ name: id + ".webp", mimeType: "image/webp", buffer: await readFile(resolve("tests/fixtures/photos/" + id + ".webp")) });
  const portrait = await heic("portrait-sideways.heic");
  await upload(page, [portrait, await heic("group.heic"), await webp("04")]);
  await visible(page, "All photos (3)");
  const sizes = () => page.evaluate(() => Promise.all([...document.querySelectorAll("article img")].map(async i => {
    await i.decode();
    return [i.alt, i.naturalWidth, i.naturalHeight];
  })));
  const expected = [["portrait-sideways", 330, 412], ["group", 412, 412], ["04", 412, 412]];
  assert.deepEqual(await sizes(), expected);
  await page.getByText("Saved in this browser", {exact: true}).waitFor();
  await page.reload();
  await visible(page, "All photos (3)");
  assert.deepEqual(await sizes(), expected);
  await click(page, "Find my photos");
  await page.getByLabel("Upload selfie").setInputFiles(portrait);
  await page.getByText("1 match for your selfie").waitFor();
  await visible(page, "Open portrait-sideways");
  await click(page, "Clear search");

  const broken = { ...portrait, name: "broken.heic", buffer: portrait.buffer.subarray(0, 900) };
  await click(page, "Upload");
  await page.locator("input[type=file][multiple]").setInputFiles([await webp("05"), broken]);
  await click(page, "Add to gallery");
  await page.getByRole("alert").filter({ hasText: /broken\.heic: This iPhone photo could not be converted/ }).waitFor();
  await click(page, "Close modal");
  await visible(page, "All photos (3)");
  assert.deepEqual(outside, []);
});

test("download all saves every match in a valid ZIP, with edits applied and originals untouched", async t => {
  const page = await open(t);
  page.setDefaultTimeout(45000);
  await page.goto(base);
  const photo = async (name, id) => ({ name: name + ".webp", mimeType: "image/webp", buffer: await readFile(resolve("tests/fixtures/photos/" + id + ".webp")) });
  await upload(page, [await photo("Trip", "01"), await photo("Other person", "05"), await photo("trip", "01"), await photo("Edited", "01")]);
  assert.equal(await page.getByRole("button", {name:/^Download/}).count(), 0);
  await click(page, "Open Edited");
  await page.getByRole("slider", {name:"Exposure"}).press("End");
  await click(page, "Close studio viewer");
  await click(page, "Find my photos");
  await page.getByLabel("Upload selfie").setInputFiles(resolve("tests/fixtures/photos/01.webp"));
  await page.getByText("3 matches for your selfie").waitFor();
  const pending = page.waitForEvent("download");
  await click(page, "Download all 3");
  const download = await pending;
  assert.equal(download.suggestedFilename(), "lensveil-photos.zip");
  await page.getByText("3 photos downloaded as a ZIP file.").waitFor();
  // Check it with an independent reader: the tar that ships with Windows and macOS opens ZIP files.
  const file = await download.path();
  const tar = process.platform === "win32" ? process.env.SystemRoot + "\\System32\\tar.exe" : "tar";
  const read = (...args) => execFileSync(tar, args, { maxBuffer: 1e8 });
  assert.deepEqual(read("-tf", file).toString().trim().split(/\r?\n/).sort(), ["Edited.jpg", "Trip.webp", "trip (2).webp"]);
  const original = await readFile(resolve("tests/fixtures/photos/01.webp"));
  assert.ok(read("-xOf", file, "Trip.webp").equals(original), "Unedited photos keep their exact file");
  assert.equal(read("-xOf", file, "Edited.jpg").readUInt16BE(0), 0xffd8);

  await page.getByLabel("Search photos").fill("Edited");
  const one = page.waitForEvent("download");
  await click(page, "Download photo");
  assert.equal((await one).suggestedFilename(), "Edited.jpg");
});

async function findSelfie(page) {
  await click(page, "Find my photos");
  await page.getByLabel("Upload selfie").setInputFiles(resolve("tests/fixtures/photos/01.webp"));
}

test("the page stays responsive while face recognition starts and scans", async t => {
  const page = await open(t);
  page.setDefaultTimeout(60000);
  await page.goto(base);
  await upload(page, everyPhoto);
  await visible(page, "All photos (27)");
  await page.evaluate(() => {
    window.longestPause = 0;
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      window.longestPause = Math.max(window.longestPause, now - last);
      last = now;
    }, 10);
  });
  await findSelfie(page);
  await page.getByText(/^\d+ match(es)? for your selfie$/).waitFor();
  const pause = await page.evaluate(() => window.longestPause);
  t.diagnostic("Longest pause " + Math.round(pause) + " ms");
  assert.ok(pause < 2500, "Page paused for " + pause + " ms");
});

test("face search still works when the background worker is missing, blocked or crashes", async t => {
  for (const mode of ["missing", "blocked", "crashes"]) {
    const page = await open(t);
    page.setDefaultTimeout(60000);
    await page.addInitScript(mode => {
      if (mode === "missing") delete window.OffscreenCanvas;
      else if (mode === "blocked") {
        window.Worker = class {
          constructor() { throw new DOMException("Workers unavailable", "SecurityError"); }
        };
      }
      else {
        const Original = window.Worker;
        window.Worker = class extends Original {
          constructor() { super(URL.createObjectURL(new Blob(["throw new Error('stopped')"]))); }
        };
      }
    }, mode);
    await page.goto(base);
    await upload(page, [everyPhoto[0], everyPhoto[4], everyPhoto[11]]);
    await findSelfie(page);
    await page.getByText("1 match for your selfie").waitFor();
    assert.equal(await tile(page).first().getAttribute("aria-label"), "Open 01");
    await page.close();
  }
});

test("people are saved before any upload and can be removed one by one without losing photos", async t => {
  const page = await open(t);
  const questions = [];
  page.on("dialog", dialog => { questions.push(dialog.message()); return dialog.accept(); });
  await page.goto(base);
  await addPerson(page, "Anna");
  await addPerson(page, "Ben");
  await page.waitForTimeout(300);
  await page.reload();
  await visible(page, "Upload photos");
  await visible(page, "Switch profile, Ben");
  await click(page, "People");
  const names = () => page.locator(".person").evaluateAll(els => els.map(el => el.querySelector("span:last-child").firstChild.data).sort());
  assert.deepEqual(await names(), ["Anna", "Ben"]);

  const add = async (id, tags) => {
    await click(page, "Upload");
    await page.locator("input[type=file][multiple]").setInputFiles(resolve("tests/fixtures/photos/" + id + ".webp"));
    for (const tag of tags) await page.getByRole("dialog").getByRole("button", {name:tag, exact:true}).click();
    await click(page, "Add to gallery");
    await page.getByRole("dialog").waitFor({state:"hidden"});
  };
  await add("16", ["Anna", "Ben"]);
  await add("10", ["Ben"]);
  await page.getByText("Saved in this browser", {exact: true}).waitFor();
  await visible(page, "Groups (1)");
  await click(page, "People");
  await click(page, "Remove Ben");
  await page.getByText("Ben removed.").waitFor();
  assert.match(questions[0], /^Remove Ben\? Their name comes off 2 photos\./);
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await click(page, "People");
    await visible(page, "Remove Anna");
    assert.deepEqual(await names(), ["Anna"]);
    await click(page, "Gallery");
    await visible(page, "All photos (2)");
    await visible(page, "Groups (0)");
    // Nobody is tagged in photo 10 now, so it must not stay hidden. Photo 16 is still Anna's.
    await visible(page, "Open 10");
    await visible(page, "Veiled (1)");
  }
  const saved = await savedRecords(page);
  assert.deepEqual(saved.people.map(p => p.label), ["Anna"]);
  assert.deepEqual(saved.photos.map(p => p.faceIds.length).sort(), [0, 1]);

  await click(page, "Show photos of Anna");
  for (const name of ["Open 16", "Open 10"]) {
    await click(page, "All photos (" + await page.locator(".filter-tabs .count").first().innerText() + ")");
    await click(page, name);
    await click(page, "Remove photo");
    await page.getByRole("dialog").waitFor({state:"hidden"});
  }
  await visible(page, "Upload photos");
  await page.waitForTimeout(300);
  await page.reload();
  await visible(page, "Switch profile, Anna");
  await click(page, "People");
  assert.deepEqual(await names(), ["Anna"]);
  await click(page, "Remove Anna");
  await page.getByText(/Add someone, then find/).waitFor();
  await page.waitForTimeout(300);
  assert.deepEqual(await savedRecords(page), { photos: [], people: [] });
});
