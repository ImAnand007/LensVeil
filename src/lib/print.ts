import { DEFAULT_RETOUCH, type RetouchSettings } from "@/store/useGalleryStore";

export function drawStudioPrint(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  settings: RetouchSettings,
  maxSide = Infinity,
) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.filter = `brightness(${100 + settings.exposure}%) contrast(${settings.contrast}%) sepia(${Math.max(0, settings.warmth)}%)`;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const cool = Math.max(0, -settings.warmth);
  if (!settings.grain && !cool) return;

  // The same print always gets the same noise. Process strips to bound memory use.
  let seed = 42;
  for (let y = 0; y < canvas.height; y += 128) {
    const strip = ctx.getImageData(0, y, canvas.width, Math.min(128, canvas.height - y));
    const pixels = strip.data;
    for (let i = 0; i < pixels.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = (seed / 4294967296 - 0.5) * settings.grain;
      pixels[i] += noise - cool;
      pixels[i + 1] += noise;
      pixels[i + 2] += noise + cool;
    }
    ctx.putImageData(strip, 0, y);
  }
}

export function hasEdits(settings: RetouchSettings) {
  return (Object.keys(DEFAULT_RETOUCH) as (keyof RetouchSettings)[]).some(key => settings[key] !== DEFAULT_RETOUCH[key]);
}

/** Returns the original file untouched, or a full-size copy with the edits drawn in. */
export async function photoFile(url: string, edits?: RetouchSettings) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Photo unavailable");
  const original = await response.blob();
  if (!edits) return original;
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  drawStudioPrint(canvas, image, edits);
  // PNG keeps any transparency. Everything else becomes a high-quality JPG.
  const type = original.type === "image/png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.95));
  if (!blob) throw new Error("Export failed");
  return blob;
}

export function saveFile(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
