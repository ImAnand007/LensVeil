"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, LockKeyhole, Pause, Play, RotateCcw, ScanFace, Sparkles, Trash2 } from "lucide-react";
import { BiometricVeilCanvas } from "./BiometricVeilCanvas";
import { Dialog } from "./Dialog";
import { FavoriteButton, type Favorites } from "./GalleryGrid";
import { drawStudioPrint, saveFile } from "@/lib/print";
import { useGalleryStore, DEFAULT_RETOUCH, type PortraitItem, type RetouchSettings } from "@/store/useGalleryStore";

function StudioPrint({ url, title, settings }: {
  url: string;
  title: string;
  settings: RetouchSettings;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const source = new Image();
    source.onload = () => setImage(source);
    source.src = url;
    return () => { source.onload = null; };
  }, [url]);
  useLayoutEffect(() => {
    if (canvas.current && image) drawStudioPrint(canvas.current, image, settings, 1440);
  }, [image, settings]);

  return <canvas ref={canvas} role="img" aria-label={title} className="h-full w-full object-contain" />;
}


const sliders = [
  ["exposure", "Exposure", -30, 30], ["contrast", "Contrast", 80, 130],
  ["warmth", "Warmth", -20, 20], ["grain", "Film grain", 0, 40],
] as const;

export function StudioLightbox({ photo, photos, favorites, slideshow, close, find, remove }: {
  photo: PortraitItem; photos: PortraitItem[]; favorites: Favorites; slideshow: boolean;
  close: () => void; find: () => void; remove: (id: string) => void;
}) {
  const {
    people, setSelectedPhotoId, matchedIds, veilEnabled, themeMode, retouchById, updateRetouch,
    applyNaturalAutoRetouch, resetRetouch, togglePhotoPublic, setActivePerson,
  } = useGalleryStore();
  const [auto, setAuto] = useState(slideshow);
  const [effect, setEffect] = useState(false);
  const [dissolve, setDissolve] = useState(0.5);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canSee = (p: PortraitItem) => !veilEnabled || !!p.isPublic || matchedIds.includes(p.id);
  const unlocked = canSee(photo);
  const retouch = retouchById[photo.id] ?? DEFAULT_RETOUCH;
  const index = photos.findIndex(p => p.id === photo.id);
  // Keep the current photo near the middle of a short strip, whatever the album size.
  const first = Math.max(0, Math.min(index - 4, photos.length - 9));
  const move = useCallback((step: number) => {
    if (!photos.length) return;
    setEffect(false);
    setError("");
    setSelectedPhotoId(photos[(index + step + photos.length) % photos.length].id);
  }, [photos, index, setSelectedPhotoId]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    window.addEventListener("keydown", key);
    const timer = auto && photos.length > 1 ? setTimeout(() => move(1), 4200) : undefined;
    return () => { window.removeEventListener("keydown", key); clearTimeout(timer); };
  }, [auto, move, photos.length]);

  async function download() {
    if (!unlocked || busy) return;
    setBusy(true);
    try {
      const img = new Image();
      img.src = photo.url;
      await img.decode();
      const canvas = document.createElement("canvas");
      drawStudioPrint(canvas, img, retouch);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Export failed");
      saveFile(blob, photo.id + "-lensveil.png");
    } catch {
      setError("Unable to save this image. Try a smaller photo.");
    } finally { setBusy(false); }
  }
  return (
    <Dialog title={slideshow ? "Slideshow" : "Photo studio"} close={close} wide>
      <div className={"studio" + (slideshow ? " presenting" : "")}>
        <div className="stage">
          <div className="print" key={photo.id}>
            {!unlocked ?
              <div className="veiled">
                <img src={photo.url} alt=""/>
                <div className="frost"><LockKeyhole size={18}/>Veiled</div>
              </div> :
              effect ? <BiometricVeilCanvas imageUrl={photo.url} isUnlocked dissolveOverride={dissolve}
                isDark={themeMode === "dark"} aspect={photo.id.startsWith("alpine-") ? 1 : 0.8}/> :
                <StudioPrint url={photo.url} title={photo.alt ?? photo.title} settings={retouch}/>}
          </div>
          {!slideshow && index >= 0 && photos.length > 1 && <div className="strip">
            {photos.slice(first, first + 9).map((p, i) => <button key={p.id} className={canSee(p) ? "" : "veiled"}
              aria-label={"Go to photo " + (first + i + 1)} aria-current={p.id === photo.id || undefined} onClick={() => move(first + i - index)}>
              <img src={p.url} alt=""/></button>)}
          </div>}
          <div className="stage-nav">
            {photos.length > 1 && <button className="icon" aria-label="Previous photo" onClick={() => move(-1)}><ChevronLeft/></button>}
            <span aria-live="polite">{slideshow && photo.title}{slideshow && " · "}{index >= 0 ? (index + 1) + " / " + photos.length : "Photo"}</span>
            {slideshow && photos.length > 1 && <button className="icon" aria-label={auto ? "Pause" : "Play"} onClick={() => setAuto(!auto)}>{auto ? <Pause/> : <Play/>}</button>}
            {photos.length > 1 && <button className="icon" aria-label="Next photo" onClick={() => move(1)}><ChevronRight/></button>}
            {unlocked && <FavoriteButton photo={photo} favorites={favorites}/>}
          </div>
        </div>
        {!slideshow && <aside className="stack">
          <h2>{unlocked ? photo.title : "Photo veiled"}</h2>
          {!unlocked ? <>
            <p>This photo is outside the current profile’s matches. Select another profile or switch off the veil to preview it.</p>
            <button className="btn primary" onClick={find}><ScanFace/>Find my photos</button>
          </> : <>
            <p>{[photo.exif.camera, photo.exif.lens, photo.exif.iso && "ISO " + photo.exif.iso, photo.exif.shutter].filter(Boolean).join(" · ")}</p>
            {photo.faceIds.length > 0 && <div className="tags" aria-label="People in this photo">
              {photo.faceIds.map(id => <button key={id} title="Switch to this profile" onClick={() => { setActivePerson(id); close(); }}>
                {people.find(p => p.id === id)?.label ?? id}</button>)}
            </div>}
            <div className="row fill">
              <button className="btn secondary" aria-pressed={!effect} onClick={() => setEffect(false)}>Retouch</button>
              <button className="btn secondary" aria-pressed={effect} onClick={() => setEffect(true)}>Veil preview</button>
            </div>
            {effect ? <label className="field">Preview dissolve
              <input type="range" min="0" max="1" step="0.01" value={dissolve} onChange={e => setDissolve(+e.target.value)}/>
              <small>This preview shows the original without retouching.</small>
            </label> : <>
              {sliders.map(([key, label, min, max]) => <label className="slider" key={key}>
                {label}<output>{retouch[key]}</output>
                <input aria-label={label} type="range" min={min} max={max} value={retouch[key]}
                  onChange={e => updateRetouch(photo.id, { [key]: +e.target.value })}/>
              </label>)}
              <div className="row fill">
                <button className="btn secondary" onClick={() => applyNaturalAutoRetouch(photo.id)}><Sparkles/>Auto</button>
                <button className="btn secondary" aria-label="Reset retouch" onClick={() => resetRetouch(photo.id)}><RotateCcw/>Reset</button>
              </div>
            </>}
            <label className="row"><input type="checkbox" checked={!!photo.isPublic} onChange={() => togglePhotoPublic(photo.id)}/>Visible to all profiles</label>
          </>}
          <button className="btn primary" disabled={!unlocked || busy} onClick={download}><Download/>{busy ? "Saving…" : "Download PNG"}</button>
          {photo.isLocalUpload && <button className="btn danger" onClick={() => {
            if (confirm("Remove this photo from your gallery? This cannot be undone. Your original file is not affected.")) remove(photo.id);
          }}><Trash2/>Remove photo</button>}
          {error && <p role="alert">{error}</p>}
        </aside>}
      </div>
    </Dialog>
  );
}
