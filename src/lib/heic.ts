// iPhone photos. Only Safari opens these itself, so other browsers need a decoder.
const brands = ["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs", "mif1", "msf1"];

/** Checks the file header. Windows often reports no type at all for a .heic file. */
export async function isHeic(file: Blob) {
  const header = new TextDecoder("latin1").decode(await file.slice(4, 12).arrayBuffer());
  return header.startsWith("ftyp") && brands.includes(header.slice(4));
}

/** Decodes in a worker on this device. The decoder is only downloaded for the first HEIC photo. */
export async function heicToJpeg(file: Blob) {
  const { heicTo } = await import("heic-to/next");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
}
