"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, ScanFace, Upload, UserPlus } from "lucide-react";
import { photoFormats, prepareRecognition, readPhoto, selfieDescriptor } from "@/lib/recognition";
import { useGalleryStore } from "@/store/useGalleryStore";
import { Dialog } from "./Dialog";

type Tab = "scan" | "enroll" | "upload";
const titles = { scan: "Find my photos", enroll: "Add person", upload: "Upload photos" };

export function UploadEnrollModal({ tab, close, complete }: {
  tab: Tab; close: () => void; complete: (filter: "all" | "mine", message: string) => void;
}) {
  const { people, localAlbum, portraits, activePersonId, queryEmbedding, filter, setActivePerson, setCustomQueryEmbedding, addPerson, addLocalPhotos } = useGalleryStore();
  const customPeople = people.filter(p => p.id.startsWith("custom-"));
  const illustrated = portraits[0]?.id.startsWith("solo-");
  const [selected, setSelected] = useState(activePersonId ?? people[0]?.id ?? "");
  const [tagged, setTagged] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [camera, setCamera] = useState("");
  const [lens, setLens] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [cameraMode, setCameraMode] = useState<"off" | "starting" | "ready">("off");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const cancelled = useRef(false);
  const stop = () => {
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  };
  useEffect(() => {
    cancelled.current = false;
    return () => { cancelled.current = true; stop(); };
  }, []);

  useEffect(() => {
    if (tab === "scan" && !illustrated) prepareRecognition();
  }, [tab, illustrated]);

  async function start() {
    setCameraMode("starting");
    setError("");
    try {
      const capture = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      if (cancelled.current || !video.current) {
        capture.getTracks().forEach(t => t.stop());
        return;
      }
      stream.current = capture;
      video.current.srcObject = capture;
      await video.current.play();
      setCameraMode("ready");
    } catch {
      stop();
      setCameraMode("off");
      setError("Camera unavailable. Check permissions or choose a reference image.");
    }
  }

  async function submit(source?: File | HTMLVideoElement) {
    if (busy) return;
    setError("");
    setBusy(true);
    const pendingUrls: string[] = [];
    try {
      if (tab === "scan") {
        if (source) {
          const capture = selfieDescriptor(source);
          if (source instanceof HTMLVideoElement) {
            stop();
            setCameraMode("off");
          }
          const vec = await capture;
          if (cancelled.current) return;
          setCustomQueryEmbedding(vec, source instanceof File ? "your selfie" : "your camera selfie");
        } else {
          setActivePerson(selected);
        }
        complete("mine", "");
      } else if (tab === "enroll") {
        const descriptor = files[0] && await selfieDescriptor(files[0]);
        if (cancelled.current) return;
        const person = addPerson(name.trim(), descriptor);
        complete("all", person.label + " is now the active profile.");
      } else {
        const prepared = [];
        for (const file of files) {
          setDone(prepared.length);
          const image = await readPhoto(file).catch((cause: Error) => {
            throw new Error(files.length > 1 ? file.name + ": " + cause.message : cause.message);
          });
          pendingUrls.push(image.src);
          if (cancelled.current) return;
          prepared.push({
            title: file.name.replace(/\.[^.]+$/, ""), url: image.src, isGroup: tagged.length > 1,
            ratio: Math.min(2.6, Math.max(0.5, image.naturalWidth / image.naturalHeight)),
            faceIds: tagged, exif: { camera, lens },
          });
        }
        // Keep a selfie search scoped to matches while the new batch is scanned.
        const keepSelfie = filter === "mine" && !!queryEmbedding && !activePersonId;
        if (!keepSelfie && tagged.length && !tagged.includes(activePersonId ?? "")) setActivePerson(tagged[0]);
        addLocalPhotos(prepared);
        pendingUrls.length = 0;
        complete(keepSelfie ? "mine" : "all", "Added " + files.length + " local photo" + (files.length === 1 ? "" : "s"));
      }
    } catch (cause) {
      if (!cancelled.current) setError(cause instanceof Error ? cause.message : "Unable to process this image. Try again.");
    } finally {
      pendingUrls.forEach(url => URL.revokeObjectURL(url));
      if (!cancelled.current) setBusy(false);
    }
  }

  return (
    <Dialog title={titles[tab]} close={close}>
      {tab === "scan" ? <div className="stack">
        {illustrated ? <p>This collection uses illustrations. Upload your photos to search by selfie.</p> : <>
          <p>Use a clear selfie with just your face. LensVeil checks every detected face in solo and group photos.</p>
          <div className="finder" onDragOver={e => e.preventDefault()} onDrop={e => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) void submit(file);
          }}>
            <ScanFace/><span>Just your face, in good light</span>
            <video className="camera" ref={video} hidden={cameraMode !== "ready"} playsInline muted/>
          </div>
          <div className="row fill">
            <label className={"btn picker " + (cameraMode === "ready" ? "secondary" : "primary")}><ImagePlus/>Upload selfie
              <input type="file" aria-label="Upload selfie" accept={photoFormats} disabled={busy} onChange={e => {
                const file = e.target.files?.[0];
                if (file) void submit(file);
                e.target.value = "";
              }}/>
            </label>
            {cameraMode === "ready" ?
              <button className="btn primary" disabled={busy} onClick={() => submit(video.current!)}><Camera/>Capture</button> :
              <button className="btn secondary" onClick={start} disabled={busy || cameraMode === "starting"}><Camera/>{cameraMode === "starting" ? "Starting…" : "Use camera"}</button>}
          </div>
          {busy && <div className="scan-progress" role="status"><progress/>Checking your selfie… The first search takes a little longer.</div>}
          <p className="scan-info">Face recognition runs in this tab. Your selfie stays out of the album. Matches can be wrong, especially for small or hidden faces.</p>
        </>}
        {people.length > 0 && <>
          <label className="field">Gallery profile
            <select disabled={busy} value={selected} onChange={e => setSelected(e.target.value)}>
              {people.map(p => <option value={p.id} key={p.id}>{p.label}</option>)}
            </select>
          </label>
          <button className="btn secondary" disabled={busy} onClick={() => submit()}><ScanFace/>Show my photos</button>
        </>}
      </div> :
      <form className="stack" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <p>{tab === "upload" ? (localAlbum ? "Add more photos to your gallery. Uploads are saved only in this browser." : "Your photos are saved only in this browser and never leave this device.") :
          "Create a profile, then tag this person in your uploads. A solo selfie also finds them by face until you reload, because face data is never saved."}</p>
        {tab === "enroll" && <label className="field">Name<input required maxLength={55} value={name} onChange={e => setName(e.target.value)} placeholder="Full name"/></label>}
        <label className="picker drop" onDragOver={e => e.preventDefault()} onDrop={e => {
          e.preventDefault();
          const dropped = Array.from(e.dataTransfer.files);
          setFiles(tab === "upload" ? dropped : dropped.slice(0, 1));
        }}>
          <ImagePlus/>
          {files.length > 1 ? files.length + " photos selected" : files[0]?.name || (tab === "upload" ? "Choose photos or drop them here" : "Choose a selfie (optional)")}
          <small>JPG, PNG, WebP or iPhone HEIC</small>
          <input type="file" accept={photoFormats} multiple={tab === "upload"} onChange={e => setFiles(Array.from(e.target.files ?? []))}/>
        </label>
        {tab === "upload" && <>
          {customPeople.length > 0 && <div className="field">Tag people in every photo ({tagged.length})
            <input type="search" placeholder="Search people…" aria-label="Search tags" onChange={e => setSearch(e.target.value)}/>
            <div className="tags">
              {customPeople.filter(p => p.label.toLowerCase().includes(search.toLowerCase())).map(p =>
                <button type="button" key={p.id} aria-pressed={tagged.includes(p.id)}
                  onClick={() => setTagged(tagged.includes(p.id) ? tagged.filter(id => id !== p.id) : [...tagged, p.id])}>
                  {tagged.includes(p.id) && <Check size={14}/>}{p.label}
                </button>)}
            </div>
          </div>}
          <p className="scan-info">Use Find my photos after uploading to search by face. No manual tags needed.</p>
          <details><summary>Camera details (optional)</summary>
            <div className="row"><input placeholder="Camera" aria-label="Camera" value={camera} onChange={e => setCamera(e.target.value)}/>
              <input placeholder="Lens" aria-label="Lens" value={lens} onChange={e => setLens(e.target.value)}/></div>
          </details>
        </>}
        <button className="btn primary" type="submit" disabled={busy || (tab === "enroll" ? !name.trim() : !files.length)}>
          {tab === "upload" ? <Upload/> : <UserPlus/>}{busy ? (files.length > 1 ? "Adding " + (done + 1) + " of " + files.length + "…" : "Processing…") : tab === "upload" ? "Add to gallery" : "Add person"}
        </button>
      </form>}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
