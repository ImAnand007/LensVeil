"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { hasEdits, photoFile, saveFile } from "@/lib/print";
import { createZip, uniqueNames } from "@/lib/zip";
import { useGalleryStore, type PortraitItem } from "@/store/useGalleryStore";

const extensions: Record<string, string> = {
  "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/svg+xml": ".svg",
};

/** Saves every listed photo at full quality with its edits. One photo is saved as is, several as a ZIP. */
export function DownloadAll({ photos, notify }: { photos: PortraitItem[]; notify: (message: string) => void }) {
  const retouch = useGalleryStore(s => s.retouchById);
  const [done, setDone] = useState<number | null>(null);
  if (!photos.length) return null;

  async function download() {
    const zip = createZip();
    const nameFor = uniqueNames();
    let missed = 0;
    let single: { blob: Blob; name: string } | undefined;
    try {
      for (const [i, photo] of photos.entries()) {
        setDone(i);
        const edits = retouch[photo.id];
        let blob: Blob;
        try {
          blob = await photoFile(photo.url, edits && hasEdits(edits) ? edits : undefined);
        } catch {
          missed++;
          continue;
        }
        const name = nameFor(photo.title, extensions[blob.type.split(";")[0]] ?? ".jpg");
        if (photos.length === 1) single = { blob, name };
        else await zip.add(name, blob);
      }
      const saved = photos.length - missed;
      if (!saved) throw new Error("These photos could not be downloaded.");
      if (single) saveFile(single.blob, single.name);
      else saveFile(zip.finish(), "lensveil-photos.zip");
      notify(missed ? "Downloaded " + saved + " of " + photos.length + " photos. The rest could not be read." :
        saved === 1 ? "Photo downloaded." : saved + " photos downloaded as a ZIP file.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "These photos could not be downloaded.");
    } finally {
      setDone(null);
    }
  }
  return (
    <button className="btn secondary" disabled={done !== null} onClick={download}><Download/>
      {done !== null ? "Preparing " + (done + 1) + " of " + photos.length + "…" : photos.length === 1 ? "Download photo" : "Download all " + photos.length}
    </button>
  );
}
