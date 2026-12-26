import test from "node:test";
import assert from "node:assert/strict";
import { createDataset } from "../src/data/sampleGallery.ts";
import { matchesPhoto, matchesFace, plausibleFace } from "../src/lib/faceDescriptor.ts";
import { createZip, uniqueNames } from "../src/lib/zip.ts";

test("the default viewer matches only their tagged solo and three groups", () => {
  const { portraits } = createDataset();
  const ids = portraits.filter(photo => matchesPhoto(photo, "p1", null, 0.54)).map(photo => photo.id);
  assert.deepEqual(ids, ["solo-p1", "grp-1", "grp-2", "grp-3"]);
});

test("sample profiles do not create face recognition matches", () => {
  const { portraits } = createDataset(500, 120);
  for (const photo of portraits) {
    assert.equal(matchesPhoto(photo, null, new Float32Array(128), 0.54), false);
    for (const id of ["p1", "p2", "p50", "p120", "p121", "p500"]) {
      assert.equal(matchesPhoto(photo, id, null, 0.54), photo.faceIds.includes(id));
    }
  }
});

test("one matching face in a group suffices and the cutoff uses Euclidean distance", () => {
  const query = new Float32Array(128);
  const near = new Float32Array(128);
  near[0] = 0.3;
  near[1] = 0.4;
  const far = new Float32Array(128).fill(0.5);
  assert.equal(matchesFace(query, [far, near, far], 0.54), true);
  assert.equal(matchesFace(query, [near], 0.49), false);
  assert.equal(matchesFace(query, [far], 0.54), false);
  assert.equal(matchesFace(query, [new Float32Array(64)], 0.54), false);
  assert.equal(matchesFace(query, [], 0.54), false);
  assert.equal(matchesPhoto({faceIds:["p1"], faces:[far]}, null, query, 0.54), false);
});

test("a tiny gallery contains no single-person group", () => {
  const data = createDataset(2, 2);
  assert.equal(data.people.length, 2);
  assert.equal(data.portraits.length, 5);
  for (const item of data.portraits) assert.equal(item.isGroup, item.faceIds.length > 1);
});

test("tiny specks and wide landscape shapes are not treated as faces", () => {
  // Real detector output: a boathouse detail, a mountain ridge, then a face in a group shot.
  assert.equal(plausibleFace({width:13, height:24}, 18), false);
  assert.equal(plausibleFace({width:303, height:152}, 18), false);
  assert.equal(plausibleFace({width:43, height:58}, 18), true);
});

test("download names are safe on every system and never collide", () => {
  const name = uniqueNames();
  assert.equal(name("Beach", ".jpg"), "Beach.jpg");
  assert.equal(name("beach", ".jpg"), "beach (2).jpg");
  assert.equal(name("../../etc: a/b?", ".png"), ".. .. etc a b.png");
  assert.equal(name(" ... ", ".jpg"), "Photo.jpg");
  assert.equal(name("CON", ".jpg"), "CON photo.jpg");
});

test("the ZIP directory points at each stored file", async () => {
  const zip = createZip(new Date(2026, 11, 25, 12, 30));
  await zip.add("Größe 写真.txt", new Blob(["123456789"]));
  await zip.add("empty.txt", new Blob([]));
  const bytes = Buffer.from(await zip.finish().arrayBuffer());
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), 2);
  const directory = bytes.readUInt32LE(end + 16);
  assert.equal(bytes.readUInt32LE(directory), 0x02014b50);
  assert.equal(bytes.readUInt32LE(directory + 16), 0xcbf43926); // The published CRC-32 check value.
  const nameLength = bytes.readUInt16LE(directory + 28);
  assert.equal(bytes.toString("utf8", directory + 46, directory + 46 + nameLength), "Größe 写真.txt");
  const second = directory + 46 + nameLength;
  assert.equal(bytes.readUInt32LE(bytes.readUInt32LE(second + 42)), 0x04034b50);
  assert.equal(second + 46 + 9, end);
});
