"use client";

import { Box, Grid2X2, LockKeyhole, ScanFace, Search, SlidersHorizontal, Trash2, UserRound, Users, X } from "lucide-react";
import { useWebGL } from "@/hooks/useWebGL";
import { useGalleryStore, type GalleryFilter } from "@/store/useGalleryStore";
import type { OpenPanel } from "./Navbar";
import { Dialog } from "./Dialog";
import { VeilSwitch } from "./HeroStage";

const filters = [
  ["all", "All photos", null], ["mine", "My photos", ScanFace], ["solo", "Portraits", UserRound],
  ["group", "Groups", Users], ["locked", "Veiled", LockKeyhole],
] as const;

export function BiometricControlBar({ open, spatial, changeLayout, counts }: {
  open: OpenPanel; spatial: boolean; changeLayout: (spatial: boolean) => void;
  counts: Record<GalleryFilter, number>;
}) {
  const { filter, setFilter, searchQuery, setSearchQuery, activePersonId, queryEmbedding } = useGalleryStore();
  const hasWebGL = useWebGL();
  return (
    <section className="toolbar" aria-label="Gallery tools">
      <div className="filter-tabs">
        {filters.filter(([id]) => id !== "locked" || filter !== "unlocked").map(([id, label, Icon]) => (
          <button key={id} aria-pressed={filter === id} aria-label={label + " (" + counts[id] + ")"}
            onClick={() => id === "mine" && !activePersonId && !queryEmbedding ? open("scan") : setFilter(id)}>
            {Icon && <Icon size={17}/>}<span className="full">{label}</span>
            <span className="short">{id === "all" ? "All" : id === "mine" ? "Mine" : label}</span>
            <span className="count">{counts[id]}</span>
          </button>
        ))}
        {filter === "unlocked" && <button aria-pressed="true" onClick={() => setFilter("all")}>Visible<span className="count">{counts.unlocked}</span><X size={14}/></button>}
      </div>
      <div className="tools">
        <label className="search">
          <Search size={18}/><input type="search" aria-label="Search photos" placeholder="Search" value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}/>
        </label>
        <VeilSwitch/>
        <button className="icon" title="Filters and settings" aria-label="Filters and settings" onClick={() => open("settings")}><SlidersHorizontal size={18}/></button>
        <div className="segmented" role="group" aria-label="View">
          <button className="icon" aria-label="Photo grid" title="Photo grid" aria-pressed={!spatial} onClick={() => changeLayout(false)}><Grid2X2 size={18}/></button>
          <button className="icon" aria-label="3D Spatial Wall" title={hasWebGL ? "3D wall" : "3D wall requires WebGL"} disabled={!hasWebGL}
            aria-pressed={spatial} onClick={() => changeLayout(true)}><Box size={19}/></button>
        </div>
      </div>
    </section>
  );
}

export function Settings({ close, counts, clearAll }: { close: () => void; clearAll: () => void; counts: Record<GalleryFilter, number> }) {
  const { threshold, setThreshold, localAlbum, setFilter, queryEmbedding } = useGalleryStore();
  return (
    <Dialog title="Filters and settings" close={close}>
      <section>
        <VeilSwitch/>
        <p>The veil blurs unmatched photos for this preview. Anyone can turn it off. It does not restrict access to files.</p>
        <div className="row wrap-row">
          <button className="btn secondary" onClick={() => { setFilter("unlocked"); close(); }}>Visible ({counts.unlocked})</button>
          <button className="btn secondary" onClick={() => { setFilter("locked"); close(); }}>Veiled ({counts.locked})</button>
        </div>
      </section>
      <section>
        <label className="field">Face match distance · {threshold.toFixed(2)}
          <input type="range" min={0.38} max={0.62} step={0.01} value={threshold}
            onChange={e => setThreshold(Number(e.target.value))}/>
        </label>
        {queryEmbedding && <p role="status">{counts.mine === 1 ? "1 photo matches" : counts.mine + " photos match"} at this distance.</p>}
        <p>Lower the distance for stricter selfie matches. Raise it to include more possible matches. Tags are unaffected.</p>
      </section>
      {localAlbum && <section>
        <h3>Saved photos</h3>
        <p>Your uploads are kept in this browser on this device. Clearing removes the photos, names and edits, and leaves an empty gallery.</p>
        <button className="btn danger" onClick={() => {
          if (confirm("Clear all your uploaded photos and the people you added from this browser? This cannot be undone. Your original files are not affected.")) clearAll();
        }}><Trash2/>Clear my photos</button>
      </section>}
      <section><button className="btn primary" onClick={close}>Done</button></section>
    </Dialog>
  );
}
