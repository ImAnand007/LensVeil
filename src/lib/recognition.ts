"use client";

import { createFaceEngine, type FaceTask } from "./faceEngine";
import { heicToJpeg, isHeic } from "./heic";

type Job = { resolve: (faces: Float32Array[]) => void; reject: (error: Error) => void };
class WorkerUnavailable extends Error {}

const modelsUrl = () => new URL("/face-models", location.origin).href;
const jobs = new Map<number, Job>();
let worker: Worker | undefined;
let nextId = 0;
let workerWorks = typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined";

function startWorker() {
  const started = new Worker(new URL("./face.worker.ts", import.meta.url), { type: "module" });
  started.onmessage = ({ data }: MessageEvent<{ id: number; faces?: Float32Array[]; error?: string }>) => {
    const job = jobs.get(data.id);
    jobs.delete(data.id);
    if (data.faces) job?.resolve(data.faces);
    else job?.reject(new Error(data.error));
  };
  // The worker itself failed to start or crashed. Its jobs continue on the page instead.
  started.onerror = () => {
    workerWorks = false;
    started.terminate();
    jobs.forEach(job => job.reject(new WorkerUnavailable()));
    jobs.clear();
  };
  return started;
}

async function askWorker(task: FaceTask, canvas?: HTMLCanvasElement) {
  let image: ImageBitmap | undefined;
  const id = nextId++;
  try {
    image = canvas && await createImageBitmap(canvas);
    if (!workerWorks) throw new WorkerUnavailable();
    worker ??= startWorker();
    const result = new Promise<Float32Array[]>((resolve, reject) => {
      jobs.set(id, { resolve, reject });
    });
    worker.postMessage({ id, task, modelsUrl: modelsUrl(), image }, image ? [image] : []);
    return result;
  } catch {
    // Creating a worker or transferring an image can fail before onerror fires.
    jobs.delete(id);
    image?.close();
    workerWorks = false;
    throw new WorkerUnavailable();
  }
}

// Browsers that cannot run the models in the background still get face search, with a pause.
let pageEngine: ReturnType<typeof createFaceEngine> | undefined;
function engineOnPage() {
  pageEngine ??= createFaceEngine(() => import("@vladmandic/face-api/dist/face-api.esm.js"), (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }, modelsUrl());
  return pageEngine;
}

async function findFaces(task: "selfie" | "photo", canvas: HTMLCanvasElement) {
  if (workerWorks) {
    try {
      return await askWorker(task, canvas);
    } catch (error) {
      if (!(error instanceof WorkerUnavailable)) throw error;
    }
  }
  return engineOnPage()[task](canvas);
}

/** Start the models in the background early. A failure here is reported when they are needed. */
export function prepareRecognition() {
  if (workerWorks) askWorker("warm").catch(() => {});
}

export const photoFormats = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

export async function readPhoto(file: File) {
  let photo: Blob = file;
  if (await isHeic(file)) {
    try {
      photo = await heicToJpeg(file);
    } catch {
      throw new Error("This iPhone photo could not be converted. Export it as a JPG and try again.");
    }
  } else if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG, WebP or HEIC photo.");
  }
  const url = URL.createObjectURL(photo);
  try {
    return await decode(url);
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function decode(url: string) {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error("Cannot read this image. Choose a valid JPG, PNG, WebP or HEIC file.");
  }
  return image;
}

// Capture the current frame immediately, before any async loading or camera shutdown.
function frame(source: HTMLVideoElement | HTMLImageElement) {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!w || !h) throw new Error("The camera is still starting. Try again in a moment.");
  const scale = Math.min(1, 2048 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function selfieDescriptor(source: File | HTMLVideoElement) {
  const image = source instanceof File ? await readPhoto(source) : source;
  try {
    const faces = await findFaces("selfie", frame(image));
    if (!faces.length) throw new Error("No face found. Try a clear, front-facing selfie in good light.");
    if (faces.length > 1) throw new Error("Several faces found. Use a selfie with only your face.");
    return faces[0];
  } finally {
    if (image instanceof HTMLImageElement) URL.revokeObjectURL(image.src);
  }
}

export async function photoDescriptors(url: string) {
  return findFaces("photo", frame(await decode(url)));
}
