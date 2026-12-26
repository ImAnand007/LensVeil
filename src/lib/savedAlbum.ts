import type { PortraitItem, RetouchSettings } from "@/store/useGalleryStore";

// Uploads live in this browser's IndexedDB. Face descriptors and selfies are never written.
type SavedPhoto = Omit<PortraitItem, "url" | "faces"> & { blob: Blob; batch: number; index: number; retouch?: RetouchSettings };
export type SavedPerson = { id: string; label: string };
export type PhotoChanges = Pick<PortraitItem, "isPublic" | "isGroup"> & { retouch?: RetouchSettings };

/** Read before the first paint, so a saved album never flashes the empty start screen. */
export const savedFlag = "lensveil-has-uploads";
const profileKey = "lensveil-profile";

/** Without the last profile, that person's own tagged photos would come back veiled. */
export function saveProfile(id: string | null) {
  try { localStorage.setItem(profileKey, id ?? ""); } catch { /* The album still loads without it. */ }
}

let opening: Promise<IDBDatabase> | undefined;
function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("lensveil", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("photos", { keyPath: "id" });
      request.result.createObjectStore("people", { keyPath: "id" });
    };
    request.onsuccess = () => {
      // Let a newer version of the app upgrade the database from another tab.
      request.result.onversionchange = () => { request.result.close(); opening = undefined; };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}

/** Runs the work in one transaction, so a batch is either saved whole or not at all. */
async function transact(work: (photos: IDBObjectStore, people: IDBObjectStore) => void) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["photos", "people"], "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    try {
      work(tx.objectStore("photos"), tx.objectStore("people"));
    } catch (error) {
      reject(error);
      tx.abort();
    }
  });
}

// Writes run in order. Otherwise a slow save could bring back a photo that was just removed.
let queue: Promise<unknown> = Promise.resolve();
function enqueue(work: () => Promise<void>) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

export function savePhotos(items: PortraitItem[], retouch: Record<string, RetouchSettings>) {
  return enqueue(async () => {
    const batch = Date.now();
    const records: SavedPhoto[] = [];
    for (const [index, { url, faces: _faces, ...details }] of items.entries()) {
      records.push({ ...details, blob: await (await fetch(url)).blob(), batch, index, retouch: retouch[details.id] });
    }
    await transact(photos => records.forEach(record => photos.add(record)));
    try { localStorage.setItem(savedFlag, "1"); } catch { /* Only the first paint depends on this. */ }
    // Ask the browser not to evict the album when disk space runs low.
    void navigator.storage?.persist?.().catch(() => {});
  });
}

/** Updates a photo only if it is still saved, in case another tab removed it. */
export function updatePhoto(id: string, changes: PhotoChanges) {
  return enqueue(() => transact(photos => {
    const request = photos.get(id);
    request.onsuccess = () => { if (request.result) photos.put({ ...request.result, ...changes }); };
  }));
}

export function savePeople(list: SavedPerson[]) {
  return enqueue(() => transact((_, people) => list.forEach(({ id, label }) => people.put({ id, label }))));
}

export type TagChanges = Pick<PortraitItem, "id" | "faceIds" | "isPublic" | "isGroup">;

/** Removes someone together with their tags, so neither can come back without the other. */
export function deletePerson(id: string, retagged: TagChanges[]) {
  return enqueue(() => transact((photos, people) => {
    people.delete(id);
    for (const { id: photoId, faceIds, isPublic, isGroup } of retagged) {
      const request = photos.get(photoId);
      request.onsuccess = () => { if (request.result) photos.put({ ...request.result, faceIds, isPublic, isGroup }); };
    }
  }));
}

export function deletePhoto(id: string) {
  return enqueue(() => transact(photos => { photos.delete(id); }));
}

export function deleteAlbum() {
  return enqueue(async () => {
    await transact((photos, people) => { photos.clear(); people.clear(); });
    try { [savedFlag, profileKey].forEach(key => localStorage.removeItem(key)); } catch { /* Nothing to clear. */ }
  });
}

export async function loadAlbum() {
  const db = await open();
  const tx = db.transaction(["photos", "people"]);
  const all = <T,>(name: string) => new Promise<T[]>((resolve, reject) => {
    const request = tx.objectStore(name).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const [records, people] = await Promise.all([all<SavedPhoto>("photos"), all<SavedPerson>("people")]);
  records.sort((a, b) => b.batch - a.batch || a.index - b.index);
  const retouch: Record<string, RetouchSettings> = {};
  const photos = records.map(({ blob, batch: _batch, index: _index, retouch: edits, ...details }): PortraitItem => {
    if (edits) retouch[details.id] = edits;
    return { ...details, url: URL.createObjectURL(blob) };
  });
  let profile: string | null = null;
  try { profile = localStorage.getItem(profileKey); } catch { /* Start without a profile. */ }
  return { photos, people, retouch, profile };
}
