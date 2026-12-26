"use client";

import { Play, ScanFace, ShieldCheck, ShieldOff, Upload } from "lucide-react";
import { useGalleryStore } from "@/store/useGalleryStore";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import type { OpenPanel } from "./Navbar";

export function VeilSwitch() {
  const { veilEnabled, setVeilEnabled } = useGalleryStore();
  const Shield = veilEnabled ? ShieldCheck : ShieldOff;
  return (
    <button role="switch" aria-label="Privacy veil" aria-checked={veilEnabled} className="veil-switch" onClick={() => setVeilEnabled(!veilEnabled)}
      title="Privacy veil: blurs unmatched photos. Anyone can turn it off.">
      <Shield size={18}/><span className="veil-name">Privacy veil</span><span className="switch"/>
    </button>
  );
}

export function HeroStage({ open, play, canPlay }: { open: OpenPanel; play: () => void; canPlay: boolean }) {
  const { portraits, localAlbum, saveState } = useGalleryStore();
  if (!portraits.length) return (
    <section className="start wrap" aria-label="Get started">
      <div>
        <h1>Add your photos</h1>
        <p>Then find yourself in them with one selfie. Your photos stay in this browser.</p>
        <button className="btn primary" onClick={() => open("upload")}><Upload/>Upload photos</button>
      </div>
      <Logo/>
    </section>
  );
  return (
    <section className="hero" aria-label="Gallery cover">
      <div className="wrap">
        <h1>{localAlbum ? "My uploads" : "Portrait Study"}</h1>
        <div className="hero-foot">
          <div className="row">
            <button className="btn primary" onClick={() => open("scan")}><ScanFace/>Find my photos</button>
            <button className="btn secondary" onClick={play} disabled={!canPlay}><Play/>Slideshow</button>
          </div>
          <div className="metadata">
            <span>{portraits.length} {portraits.length === 1 ? "photo" : "photos"}</span>
            {localAlbum && <span>{{ saving: "Saving…", saved: "Saved in this browser", failed: "Not saved" }[saveState]}</span>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** One tap on a face shows that person's photos. A second tap shows everything again. */
export function Faces() {
  const { people, activePersonId, queryEmbedding, filter, setActivePerson, setFilter } = useGalleryStore();
  const shown = people.filter(p => p.id.startsWith("custom-")).slice(0, 40);
  if (!shown.length) return null;
  return (
    <section className="faces" aria-label="People in this album">
      {shown.map(p => {
        const active = activePersonId === p.id && (filter === "mine" || !!queryEmbedding);
        return (
          <button key={p.id} className="face" aria-pressed={active} aria-label={"Show photos of " + p.label}
            onClick={() => { if (!active) setActivePerson(p.id); setFilter(active && filter === "mine" ? "all" : "mine"); }}>
            <Avatar person={p}/>{p.label.split(" ")[0]}
          </button>
        );
      })}
    </section>
  );
}
