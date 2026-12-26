import { plausibleFace } from "./faceDescriptor";

export type FaceApi = typeof import("@vladmandic/face-api");
export type FaceCanvas = HTMLCanvasElement | OffscreenCanvas;
export type FaceTask = "warm" | "selfie" | "photo";

// Faces narrower than this hold too little detail for a useful descriptor.
const minFaceWidth = 18;

/** The recognition steps, shared by the background worker and the main-thread fallback. */
export function createFaceEngine(
  load: () => Promise<FaceApi>,
  createCanvas: (width: number, height: number) => FaceCanvas,
  modelsUrl: string,
) {
  let loading: Promise<FaceApi> | undefined;
  function networks() {
    loading ??= load().then(async api => {
      await Promise.all([api.nets.ssdMobilenetv1, api.nets.faceLandmark68Net, api.nets.faceRecognitionNet]
        .map(net => net.loadFromUri(modelsUrl)));
      return api;
    }).catch(() => {
      loading = undefined;
      throw new Error("Face recognition could not load. Check the local server and try again.");
    });
    return loading;
  }

  // The library's types only know page canvases. It accepts any canvas registered with its environment.
  const asInput = (canvas: FaceCanvas) => canvas as HTMLCanvasElement;
  async function detect(canvas: FaceCanvas, minWidth = minFaceWidth) {
    const api = await networks();
    const options = new api.SsdMobilenetv1Options({ minConfidence: 0.45, maxResults: 100 });
    const faces = await api.detectAllFaces(asInput(canvas), options).withFaceLandmarks().withFaceDescriptors();
    return faces.filter(face => plausibleFace(face.detection.box, minWidth));
  }

  return {
    /** The first run of each network is slow while the graphics card compiles it. Get that over with early. */
    async warm() {
      const api = await networks();
      const blank = createCanvas(160, 160);
      blank.getContext("2d");
      await detect(blank);
      await api.nets.faceLandmark68Net.detectLandmarks(asInput(blank));
      await api.nets.faceRecognitionNet.computeFaceDescriptor(asInput(blank));
      return [];
    },

    /** The person taking a selfie fills a fair share of it, so distant bystanders are ignored. */
    async selfie(canvas: FaceCanvas) {
      const faces = await detect(canvas, Math.max(minFaceWidth, Math.min(canvas.width, canvas.height) * 0.08));
      return faces.map(face => face.descriptor);
    },

    async photo(canvas: FaceCanvas) {
      const faces = (await detect(canvas)).map(({ detection: { box }, descriptor }) => ({
        x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, descriptor,
      }));

      // SSD resizes the full frame. Overlapping crops give smaller faces in large
      // group shots a second pass without splitting people at the center seams.
      const { width, height } = canvas;
      if (Math.max(width, height) > 1152) {
        const crop = createCanvas(Math.ceil(width * 0.6), Math.ceil(height * 0.6));
        const ctx = crop.getContext("2d") as CanvasRenderingContext2D;
        for (const x of [0, width - crop.width]) {
          for (const y of [0, height - crop.height]) {
            ctx.drawImage(canvas, -x, -y);
            for (const { detection: { box }, descriptor } of await detect(crop)) {
              const cx = x + box.x + box.width / 2;
              const cy = y + box.y + box.height / 2;
              const duplicate = faces.some(f => Math.hypot(f.x - cx, f.y - cy) < Math.max(f.width, box.width) * 0.45);
              if (!duplicate) faces.push({ x: cx, y: cy, width: box.width, descriptor });
            }
          }
        }
      }
      return faces.map(f => f.descriptor);
    },
  };
}
