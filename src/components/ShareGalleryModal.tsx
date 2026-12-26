"use client";

import { useState } from "react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import { useGalleryStore } from "@/store/useGalleryStore";
import { Dialog } from "./Dialog";

export function ShareGalleryModal({ close }: { close: () => void }) {
  const { localAlbum, people, portraits, datasetConfig } = useGalleryStore();
  const [sharePersonId, setSharePersonId] = useState<string>("guest");
  const [requireVeil, setRequireVeil] = useState<boolean>(true);
  const [copied, setCopied] = useState(false);
  const [shareError, setShareError] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3100";
  const params = new URLSearchParams();
  params.set("veil", requireVeil ? "1" : "0");
  params.set("people", String(datasetConfig.totalPeople));
  params.set("group", String(datasetConfig.largeGroupSize));
  const samples = people.filter(p => !p.id.startsWith("custom-"));
  const recipient = samples.some(p => p.id === sharePersonId) ? sharePersonId : "guest";
  params.set("person", recipient);
  const shareUrl = `${origin}/?${params.toString()}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareError(false);
    } catch {
      setShareError(true);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "LensVeil", text: "Open the sample gallery.", url: shareUrl });
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) setShareError(true);
      }
    } else {
      await copyLink();
    }
  };

  const exportManifest = () => {
    const manifest = {
      exportedAt: new Date().toISOString(),
      totalPeople: people.length,
      totalPortraits: portraits.length,
      people: people.map((p) => ({ id: p.id, label: p.label })),
      portraits: portraits.map((p) => ({
        id: p.id,
        title: p.title,
        isGroup: p.isGroup,
        faceIds: p.faceIds,
        exif: p.exif,
        isPublic: Boolean(p.isPublic),
      })),
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lensveil-gallery-manifest.json";
    a.click();
    URL.revokeObjectURL(url);
  };


  return (
    <Dialog title={localAlbum ? "Export gallery" : "Share gallery"} close={close}>
      <div className="stack">
        {localAlbum ? <p>Uploads are kept only in this browser. Open a photo to save a PNG, or export the gallery details below.</p> : <>
        <p>This link opens the sample collection with your chosen preview settings. It excludes uploads, edits and local profiles.</p>
        {samples.length > 0 && <label className="field">Preview as
          <select value={recipient} onChange={e => { setSharePersonId(e.target.value); setCopied(false); }}>
            <option value="guest">Guest</option>
            {samples.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>}
        <label className="row"><input type="checkbox" checked={requireVeil} onChange={e => { setRequireVeil(e.target.checked); setCopied(false); }}/>Start with privacy veil on</label>
        <p>Anyone can turn off the veil. Localhost links work only on this device.</p>
        <input aria-label="Gallery link" readOnly value={shareUrl} onFocus={e => e.target.select()}/>
        {shareError && <p role="alert">Select the link above and copy it manually.</p>}
        <div className="row fill">
          <button className="btn primary" onClick={copyLink}>{copied ? <Check/> : <Copy/>}{copied ? "Copied" : "Copy link"}</button>
          {typeof navigator.share === "function" && <button className="btn secondary" onClick={nativeShare}><Share2/>Share via…</button>}
        </div>
        </>}
        <button className="btn secondary" onClick={exportManifest}><Download/>Export gallery metadata</button>
        <p>The JSON file includes local names and tags. It excludes images and face recognition data.</p>
      </div>
    </Dialog>
  );
}
