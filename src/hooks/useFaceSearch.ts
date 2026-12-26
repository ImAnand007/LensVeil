"use client";

import { useEffect, useState } from "react";
import { photoDescriptors } from "@/lib/recognition";
import { useGalleryStore } from "@/store/useGalleryStore";

export function useFaceSearch() {
  const { queryEmbedding, portraits, setFaces } = useGalleryStore();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(0);
  // New batches are prepended. Indexing a photo should not restart its own queue.
  const batch = portraits[0]?.id;
  const illustrated = batch?.startsWith("solo-");
  const scanned = portraits.filter(photo => photo.faces !== undefined).length;
  const total = portraits.length;
  const pending = !!queryEmbedding && !illustrated && scanned + failed < total;

  useEffect(() => {
    let stopped = false;
    setFailed(0);
    if (!queryEmbedding || illustrated) return;
    const queue = useGalleryStore.getState().portraits.filter(photo => !photo.faces);
    async function scan() {
      for (const photo of queue) {
        if (stopped) return;
        try {
          // Yield between photos so navigation and cancellation stay responsive.
          await new Promise(resolve => setTimeout(resolve, 0));
          if (stopped) return;
          const faces = await photoDescriptors(photo.url);
          if (!stopped) setFaces(photo.id, faces);
        } catch {
          if (!stopped) setFailed(n => n + 1);
        }
      }
    }
    void scan();
    return () => { stopped = true; };
  }, [queryEmbedding, batch, illustrated, attempt, setFaces]);
  return { scanned, total, pending, failed, illustrated, retry: () => setAttempt(n => n + 1) };
}
