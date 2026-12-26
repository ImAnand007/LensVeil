import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

// Only publish the three networks used by the browser. Never fetch models at runtime.
const require = createRequire(import.meta.url);
const source = join(dirname(require.resolve("@vladmandic/face-api")), "../model");
const target = "public/face-models";
await mkdir(target, { recursive: true });
for (const network of ["ssd_mobilenetv1", "face_landmark_68", "face_recognition"]) {
  for (const suffix of [".bin", "-weights_manifest.json"]) {
    const name = network + "_model" + suffix;
    await copyFile(join(source, name), join(target, name));
  }
}
