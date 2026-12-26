"use client";

import { create } from "zustand";
import { matchesPhoto } from "@/lib/faceDescriptor";
import { createDataset, type AttendeeProfile } from "@/data/sampleGallery";

export interface ExifData {
  camera: string;
  lens: string;
  iso: number;
  shutter: string;
}

export interface RetouchSettings {
  exposure: number; // -30 to +30
  contrast: number; // 80 to 130 (%)
  warmth: number; // -20 to +20
  grain: number; // 0 to 40 (%)
}

export interface PortraitItem {
  id: string;
  title: string;
  alt?: string;
  ratio?: number; // Width divided by height in the grid.
  url: string;
  isGroup: boolean;
  faceIds: string[];
  faces?: Float32Array[];
  exif: ExifData;
  isPublic?: boolean;
  isLocalUpload?: boolean;
  capturedAt?: string;
}

export type GalleryFilter = "all" | "mine" | "unlocked" | "solo" | "group" | "locked";

export const DEFAULT_RETOUCH: RetouchSettings = {
  exposure: 0,
  contrast: 100,
  warmth: 0,
  grain: 0,
};

interface GalleryState {
  people: AttendeeProfile[];
  portraits: PortraitItem[];
  activePersonId: string | null;
  queryEmbedding: Float32Array | null;
  querySourceLabel: string;
  threshold: number;
  matchedIds: string[];
  localAlbum: boolean;
  saveState: "saving" | "saved" | "failed";
  filter: GalleryFilter;
  searchQuery: string;
  veilEnabled: boolean;
  datasetConfig: {
    totalPeople: number;
    largeGroupSize: number;
  };
  selectedPhotoId: string | null;
  retouchById: Record<string, RetouchSettings>;
  themeMode: "dark" | "light";
  unlockProgress: number;

  initDataset: (totalPeople: number, largeGroupSize: number) => void;
  setActivePerson: (personId: string | null) => void;
  setCustomQueryEmbedding: (vec: Float32Array, label: string) => void;
  setThreshold: (threshold: number) => void;
  setFaces: (id: string, faces: Float32Array[]) => void;
  setFilter: (filter: GalleryFilter) => void;
  setSearchQuery: (q: string) => void;
  setVeilEnabled: (enabled: boolean) => void;
  setSelectedPhotoId: (id: string | null) => void;
  setSelectedPortraitId: (id: string | null) => void;
  setThemeMode: (mode: "dark" | "light") => void;
  toggleTheme: () => void;
  addPerson: (label: string, face?: Float32Array) => AttendeeProfile;
  addLocalPhotos: (
    items: Array<{
      title: string;
      url: string;
      ratio: number;
      isGroup: boolean;
      faceIds: string[];
      exif?: Partial<ExifData>;
    }>
  ) => void;
  setSaveState: (saveState: GalleryState["saveState"]) => void;
  restoreAlbum: (saved: { photos: PortraitItem[]; people: AttendeeProfile[]; retouch: Record<string, RetouchSettings>; profile: string | null }) => void;
  removePhoto: (photoId: string) => void;
  removePerson: (personId: string) => PortraitItem[];
  clearUploads: () => void;
  togglePhotoPublic: (photoId: string) => void;
  updateRetouch: (photoId: string, patch: Partial<RetouchSettings>) => void;
  applyNaturalAutoRetouch: (photoId: string) => void;
  resetRetouch: (photoId: string) => void;
}

// A face query only uses detected faces. A named profile may also use explicit tags.
type SearchState = Pick<GalleryState, "portraits" | "activePersonId" | "queryEmbedding" | "threshold">;
function results({ portraits, activePersonId, queryEmbedding, threshold }: SearchState) {
  return portraits.filter(p => matchesPhoto(p, activePersonId, queryEmbedding, threshold)).map(p => p.id);
}

export const useGalleryStore = create<GalleryState>((set, get) => {
  function updateSearch(patch: Partial<GalleryState>) {
    set(state => ({ ...patch, matchedIds: results({ ...state, ...patch }) }));
  }
  return {
    people: [],
    portraits: [],
    activePersonId: null,
    queryEmbedding: null,
    querySourceLabel: "Unverified Guest",
    threshold: 0.48,
    matchedIds: [],
    localAlbum: false,
    saveState: "saved",
    filter: "all",
    searchQuery: "",
    veilEnabled: true,
    datasetConfig: { totalPeople: 0, largeGroupSize: 0 },
    selectedPhotoId: null,
    retouchById: {},
    themeMode: "dark",
    unlockProgress: 1,

    // Illustrated collections, opened by link for testing.
    initDataset: (totalPeople, largeGroupSize) => {
      if (get().localAlbum) return;
      const safePeople = Math.max(2, Math.min(2000, Math.floor(totalPeople)));
      const safeGroup = Math.max(2, Math.min(safePeople, Math.floor(largeGroupSize)));
      const { people, portraits } = createDataset(safePeople, safeGroup);
      const customPeople = get().people.filter((p) => p.id.startsWith("custom-"));
      const mergedPeople = [...people, ...customPeople];
      const selected = mergedPeople.find(p => p.id === get().activePersonId) ?? null;

      updateSearch({
        people: mergedPeople,
        portraits,
        activePersonId: selected?.id ?? null,
        queryEmbedding: selected?.face ?? null,
        querySourceLabel: selected?.label ?? "Unverified Guest",
        datasetConfig: { totalPeople: safePeople, largeGroupSize: safeGroup },
        selectedPhotoId: null,
      });
    },

    setActivePerson: (personId) => {
      const person = get().people.find(p => p.id === personId);
      updateSearch({
        activePersonId: person?.id ?? null,
        queryEmbedding: person?.face ?? null,
        querySourceLabel: person?.label ?? (get().localAlbum ? "My uploads" : "Unverified Guest"),
      });
    },

    setCustomQueryEmbedding: (queryEmbedding, querySourceLabel) =>
      updateSearch({ activePersonId: null, queryEmbedding, querySourceLabel }),
    setThreshold: (threshold) => updateSearch({ threshold }),
    setFaces: (id, faces) => {
      const portraits = get().portraits.map(p => p.id === id ? {
        ...p, faces, isGroup: p.isLocalUpload ? faces.length > 1 || p.faceIds.length > 1 : p.isGroup,
      } : p);
      updateSearch({ portraits });
    },
    setFilter: (filter) => set({ filter }),
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setVeilEnabled: (veilEnabled) =>
      set({ veilEnabled }),
    setSelectedPhotoId: (selectedPhotoId) => set({ selectedPhotoId }),
    setSelectedPortraitId: (selectedPhotoId) => set({ selectedPhotoId }),
    setThemeMode: (themeMode) => set({ themeMode }),
    toggleTheme: () =>
      set((state) => ({
        themeMode: state.themeMode === "dark" ? "light" : "dark",
      })),

    addPerson: (label, face) => {
      const existing = get().people;
      const newPerson: AttendeeProfile = {
        id: "custom-" + crypto.randomUUID(),
        label: label.trim() || "New person",
        face,
      };
      set({ people: [newPerson, ...existing] });
      get().setActivePerson(newPerson.id);
      return newPerson;
    },

    addLocalPhotos: (items) => {
      if (!items.length) return;
      const created: PortraitItem[] = items.map(item => ({
        id: "local-" + crypto.randomUUID(),
        title: item.title,
        url: item.url,
        ratio: item.ratio,
        isGroup: item.isGroup,
        faceIds: item.faceIds,
        isPublic: item.faceIds.length === 0,
        exif: {
          camera: item.exif?.camera || "Local upload",
          lens: item.exif?.lens || "",
          iso: item.exif?.iso ?? 0,
          shutter: item.exif?.shutter ?? "",
        },
        isLocalUpload: true,
        capturedAt: new Date().toLocaleDateString(),
      }));
      const state = get();
      const custom = state.people.filter(p => p.id.startsWith("custom-"));
      const selected = custom.find(p => p.id === state.activePersonId);
      // Replace an illustrated collection only after the full upload batch has decoded successfully.
      updateSearch({
        localAlbum: true,
        people: custom,
        portraits: [...created, ...state.portraits.filter(p => p.isLocalUpload)],
        activePersonId: selected?.id ?? null,
        querySourceLabel: selected?.label ?? (state.queryEmbedding ? state.querySourceLabel : "My uploads"),
        selectedPhotoId: null,
        retouchById: state.localAlbum ? state.retouchById : {},
        datasetConfig: { totalPeople: custom.length, largeGroupSize: 0 },
      });
    },

    setSaveState: (saveState) => set({ saveState }),

    restoreAlbum: ({ photos, people, retouch, profile }) => {
      const state = get();
      // Keep anything added while the saved album was loading.
      const portraits = state.portraits.filter(p => p.isLocalUpload);
      const custom = state.people.filter(p => p.id.startsWith("custom-"));
      const ids = new Set([...portraits, ...custom].map(item => item.id));
      const mergedPeople = [...custom, ...people.filter(p => !ids.has(p.id))];
      if (!photos.length && !state.localAlbum) {
        // Only people were saved. Leave the empty gallery or illustrated collection as it is.
        set({ people: [...mergedPeople, ...state.people.filter(p => !p.id.startsWith("custom-"))] });
        if (!state.portraits.length && !state.activePersonId && !state.queryEmbedding) get().setActivePerson(profile);
        return;
      }
      const selected = mergedPeople.find(p => p.id === (state.localAlbum ? state.activePersonId : profile));
      updateSearch({
        localAlbum: true,
        people: mergedPeople,
        portraits: [...portraits, ...photos.filter(p => !ids.has(p.id))],
        activePersonId: selected?.id ?? null,
        querySourceLabel: selected?.label ?? (state.queryEmbedding ? state.querySourceLabel : "My uploads"),
        selectedPhotoId: null,
        retouchById: { ...retouch, ...(state.localAlbum ? state.retouchById : {}) },
        datasetConfig: { totalPeople: mergedPeople.length, largeGroupSize: 0 },
      });
    },

    removePhoto: (photoId) =>
      updateSearch({
        portraits: get().portraits.filter(p => p.id !== photoId), selectedPhotoId: null,
        localAlbum: get().portraits.some(p => p.isLocalUpload && p.id !== photoId),
      }),

    removePerson: (personId) => {
      const state = get();
      const retagged: PortraitItem[] = [];
      const portraits = state.portraits.map(photo => {
        if (!photo.faceIds.includes(personId)) return photo;
        const faceIds = photo.faceIds.filter(id => id !== personId);
        const changed = {
          ...photo, faceIds,
          // With nobody left to match, the veil would hide this photo from everyone.
          isPublic: photo.isPublic || !faceIds.length,
          isGroup: faceIds.length > 1 || (photo.faces ? photo.faces.length > 1 : photo.isGroup && photo.faceIds.length < 2),
        };
        retagged.push(changed);
        return changed;
      });
      updateSearch({
        portraits, people: state.people.filter(p => p.id !== personId),
        ...(state.activePersonId === personId ? {
          activePersonId: null, queryEmbedding: null, querySourceLabel: state.localAlbum ? "My uploads" : "Unverified Guest",
        } : {}),
      });
      return retagged;
    },

    clearUploads: () => {
      get().portraits.forEach(p => { if (p.isLocalUpload) URL.revokeObjectURL(p.url); });
      updateSearch({
        localAlbum: false, saveState: "saved", people: [], portraits: [], retouchById: {}, selectedPhotoId: null,
        activePersonId: null, queryEmbedding: null, querySourceLabel: "Unverified Guest",
        filter: "all", searchQuery: "", datasetConfig: { totalPeople: 0, largeGroupSize: 0 },
      });
    },

    togglePhotoPublic: (photoId) =>
      set((state) => ({
        portraits: state.portraits.map((p) =>
          p.id === photoId ? { ...p, isPublic: !p.isPublic } : p
        ),
      })),

    updateRetouch: (photoId, patch) =>
      set((state) => ({
        retouchById: {
          ...state.retouchById,
          [photoId]: {
            ...(state.retouchById[photoId] ?? DEFAULT_RETOUCH),
            ...patch,
          },
        },
      })),

    applyNaturalAutoRetouch: (photoId) =>
      set((state) => ({
        retouchById: {
          ...state.retouchById,
          [photoId]: {
            exposure: 6,
            contrast: 108,
            warmth: 5,
            grain: 16,
          },
        },
      })),

    resetRetouch: (photoId) =>
      set((state) => ({
        retouchById: {
          ...state.retouchById,
          [photoId]: { ...DEFAULT_RETOUCH },
        },
      })),
  };
});
