import { createFaceEngine, type FaceTask } from "./faceEngine";

type Request = { id: number; task: FaceTask; modelsUrl: string; image?: ImageBitmap };
const scope = self as unknown as {
  onmessage: (event: MessageEvent<Request>) => void;
  postMessage: (message: { id: number; faces?: Float32Array[]; error?: string }) => void;
};

const createCanvas = (width: number, height: number) => new OffscreenCanvas(width, height);

async function load() {
  const api = await import("@vladmandic/face-api/dist/face-api.esm.js");
  // Workers have no page elements. Give the library off-screen canvases in their place.
  class Unavailable {}
  api.env.setEnv({
    Canvas: OffscreenCanvas, CanvasRenderingContext2D: OffscreenCanvasRenderingContext2D, ImageData,
    Image: Unavailable, Video: Unavailable,
    createCanvasElement: () => {
      const canvas = createCanvas(1, 1);
      // The first context decides how a canvas is drawn. The library asks for a software one, which
      // rounds shrunken photos differently here than on the page and can tip a borderline match.
      canvas.getContext("2d");
      return canvas;
    },
    createImageElement: () => new Unavailable(),
    createVideoElement: () => new Unavailable(),
    fetch: (url: string, init?: RequestInit) => fetch(url, init),
    readFile: () => { throw new Error("No file system in a worker"); },
  } as unknown as Parameters<typeof api.env.setEnv>[0]);
  return api;
}

let engine: ReturnType<typeof createFaceEngine> | undefined;
// One job at a time. Running several at once would only compete for the graphics card.
let queue: Promise<unknown> = Promise.resolve();

scope.onmessage = ({ data: { id, task, modelsUrl, image } }) => {
  queue = queue.then(async () => {
    try {
      engine ??= createFaceEngine(load, createCanvas, modelsUrl);
      let faces: Float32Array[];
      if (task === "warm" || !image) faces = await engine.warm();
      else {
        const canvas = createCanvas(image.width, image.height);
        canvas.getContext("2d")!.drawImage(image, 0, 0);
        image.close();
        faces = await engine[task](canvas);
      }
      scope.postMessage({ id, faces });
    } catch (error) {
      scope.postMessage({ id, error: error instanceof Error ? error.message : "Face recognition failed. Try again." });
    }
  });
};
