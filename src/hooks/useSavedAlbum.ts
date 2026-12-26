"use client";

import { useEffect } from "react";
import { loadAlbum, savedFlag, savePeople, savePhotos, saveProfile, updatePhoto, type PhotoChanges } from "@/lib/savedAlbum";
import { useGalleryStore } from "@/store/useGalleryStore";

/** Restores saved uploads on load, then writes later uploads, tags and edits as they happen. */
export function useSavedAlbum(notify: (message: string) => void) {
  useEffect(() => {
    let stopped = false;
    let unsubscribe = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const photos = new Map<string, PhotoChanges>();
    const people = new Set<string>();
    let profile: string | null | undefined;
    const { setSaveState } = useGalleryStore.getState();

    const current = () => {
      const { portraits, retouchById, localAlbum } = useGalleryStore.getState();
      return localAlbum ? portraits.filter(p => p.isLocalUpload).map(photo => ({ photo,
        changes: { isPublic: photo.isPublic, isGroup: photo.isGroup, retouch: retouchById[photo.id] } })) : [];
    };
    const failed = () => {
      setSaveState("failed");
      if (!stopped) notify("This browser could not save your latest changes. They will be lost on reload.");
    };
    function saveEdits() {
      clearTimeout(timer);
      for (const { photo, changes } of current()) {
        const before = photos.get(photo.id);
        if (!before || (before.isPublic === changes.isPublic && before.isGroup === changes.isGroup && before.retouch === changes.retouch)) continue;
        photos.set(photo.id, changes);
        updatePhoto(photo.id, changes).catch(failed);
      }
    }
    function sync() {
      const state = useGalleryStore.getState();
      // An illustrated collection has its own profiles, which must not replace the saved one.
      if ((state.localAlbum || !state.portraits.length) && state.activePersonId !== profile) {
        profile = state.activePersonId;
        saveProfile(profile);
      }
      // Mark items before saving. A failed write reports once and does not retry in a loop.
      const newPeople = state.people.filter(p => p.id.startsWith("custom-") && !people.has(p.id));
      newPeople.forEach(p => people.add(p.id));
      if (newPeople.length) savePeople(newPeople).catch(failed);
      if (!state.localAlbum) return;
      const added = current().filter(({ photo }) => !photos.has(photo.id));
      added.forEach(({ photo, changes }) => photos.set(photo.id, changes));
      if (added.length) {
        setSaveState("saving");
        savePhotos(added.map(item => item.photo), state.retouchById)
          .then(() => { if (useGalleryStore.getState().saveState === "saving") setSaveState("saved"); }, failed);
      }
      clearTimeout(timer);
      timer = setTimeout(saveEdits, 300);
    }

    loadAlbum().then(saved => {
      if (stopped) return;
      if (saved.photos.length || saved.people.length) {
        useGalleryStore.getState().restoreAlbum(saved);
        saved.people.forEach(p => people.add(p.id));
        const ids = new Set(saved.photos.map(p => p.id));
        for (const { photo, changes } of current()) if (ids.has(photo.id)) photos.set(photo.id, changes);
      }
      if (!saved.photos.length) {
        try { localStorage.removeItem(savedFlag); } catch { /* Storage is optional. */ }
      }
    }).catch(() => {
      // Private windows can block storage. Uploads still work, and saving will report the problem.
      let expected = false;
      try { expected = !!localStorage.getItem(savedFlag); } catch { /* Storage is optional. */ }
      if (expected && !stopped) notify("Your saved photos could not be opened. Reload to try again.");
    }).finally(() => {
      if (stopped) return;
      delete document.documentElement.dataset.restoring;
      unsubscribe = useGalleryStore.subscribe(sync);
      sync();
    });
    window.addEventListener("pagehide", saveEdits);
    return () => {
      stopped = true;
      unsubscribe();
      clearTimeout(timer);
      window.removeEventListener("pagehide", saveEdits);
    };
  }, [notify]);
}
