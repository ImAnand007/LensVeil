// A minimal ZIP writer. Photos are already compressed, so files are stored as they are.
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Writes little-endian fields, each given as [size in bytes, value]. */
function fields(...list: [2 | 4, number][]) {
  const view = new DataView(new ArrayBuffer(list.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of list) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return view.buffer;
}

export function createZip(now = new Date()) {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0, directorySize = 0, count = 0;
  return {
    /** Only one file is read into memory at a time. The ZIP refers to the original blobs. */
    async add(name: string, blob: Blob) {
      const path = new TextEncoder().encode(name);
      if (offset + blob.size + directorySize + 1024 > 0xffffffff || count === 0xffff) throw new RangeError("This download is over the 4 GB ZIP limit.");
      const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
      // Version 2.0, UTF-8 names, stored without compression.
      const shared: [2 | 4, number][] = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, blob.size], [4, blob.size], [2, path.length], [2, 0]];
      parts.push(fields([4, 0x04034b50], ...shared), path, blob);
      directory.push(fields([4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), path);
      offset += 30 + path.length + blob.size;
      directorySize += 46 + path.length;
      count++;
    },
    finish: () => new Blob([...parts, ...directory,
      fields([4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, directorySize], [4, offset], [2, 0])], { type: "application/zip" }),
  };
}

/** Turns photo titles into file names that work on every system, without duplicates. */
export function uniqueNames() {
  const used = new Set<string>();
  return (title: string, extension: string) => {
    // oxlint-disable-next-line no-control-regex
    const clean = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120).replace(/[. ]+$/, "") || "Photo";
    const base = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean) ? clean + " photo" : clean;
    let name = base + extension;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = base + " (" + n + ")" + extension;
    used.add(name.toLowerCase());
    return name;
  };
}
