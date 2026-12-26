"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { BiometricControlBar, Settings } from "@/components/BiometricControlBar";
import { GalleryGrid, People } from "@/components/GalleryGrid";
import { Faces, HeroStage } from "@/components/HeroStage";
import { Navbar, type Section, type Panel } from "@/components/Navbar";
import { ShareGalleryModal } from "@/components/ShareGalleryModal";
import { StudioLightbox } from "@/components/StudioLightbox";
import { UploadEnrollModal } from "@/components/UploadEnrollModal";
import { Dialog } from "@/components/Dialog";
import { DownloadAll } from "@/components/DownloadAll";
import { deleteAlbum, deletePerson, deletePhoto } from "@/lib/savedAlbum";
import { useSavedAlbum } from "@/hooks/useSavedAlbum";
import { useFaceSearch } from "@/hooks/useFaceSearch";
import { useGalleryStore, type GalleryFilter, type PortraitItem } from "@/store/useGalleryStore";

const savedKey = "lensveil-favorites";

export default function HomePage() {
  const scan = useFaceSearch();
  const {
    activePersonId, localAlbum, initDataset, setActivePerson, setVeilEnabled, veilEnabled, matchedIds, filter, setFilter, searchQuery,
    setSearchQuery, portraits, people, selectedPhotoId, setSelectedPhotoId, querySourceLabel, queryEmbedding, saveState, removePhoto, removePerson, clearUploads,
  } = useGalleryStore();
  const [section, setSection] = useState<Section>("Gallery");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [spatial, setSpatial] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  useSavedAlbum(setMessage);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(savedKey) || "[]");
      if (Array.isArray(saved)) setIds(saved.filter(id => typeof id === "string"));
    } catch { /* Storage is optional in private browsing. */ }
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  // Hydrate shared link parameters (?person=...&veil=...&people=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const peopleParam = Number(params.get("people"));
    if (Number.isInteger(peopleParam) && peopleParam >= 2) {
      const group = Number(params.get("group"));
      const groupSize = Number.isInteger(group) && group >= 2 ? group : peopleParam === 12 ? 5 : Math.max(25, Math.floor(peopleParam / 3));
      initDataset(peopleParam, groupSize);
    }
    const veilParam = params.get("veil");
    if (veilParam === "0") setVeilEnabled(false);
    if (veilParam === "1") setVeilEnabled(true);

    const personParam = params.get("person");
    if (personParam === "guest" || (!personParam && (params.has("veil") || params.has("people")))) {
      setActivePerson(null);
    } else if (personParam) {
      setActivePerson(personParam);
    }
  }, [initDataset, setActivePerson, setVeilEnabled]);


  function saveFavorites(next: string[]) {
    setIds(next);
    try { localStorage.setItem(savedKey, JSON.stringify(next)); }
    catch { setMessage("Favorites will only last for this visit."); }
  }
  const favorites = { ids, toggle: (id: string) =>
    saveFavorites(ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]) };
  const notDeleted = () => setMessage("This browser could not delete the saved copy. It may return on reload.");
  function clearAll() {
    clearUploads();
    saveFavorites(ids.filter(id => !id.startsWith("local-")));
    deleteAlbum().then(() => setMessage("Your photos and people were cleared from this browser."), notDeleted);
    navigate("Gallery");
  }
  function remove(id: string) {
    if (portraits.length === 1) navigate("Gallery");
    removePhoto(id);
    saveFavorites(ids.filter(item => item !== id));
    deletePhoto(id).then(() => setMessage("Photo removed."), notDeleted);
  }
  function forget(id: string, label: string) {
    deletePerson(id, removePerson(id)).then(() => setMessage(label + " removed."), notDeleted);
  }
  const close = () => setPanel(null);
  function navigate(target: Section, tab: GalleryFilter = "all") {
    setSection(target);
    setFilter(tab);
    setSearchQuery("");
    setSpatial(false);
    close();
    // Search results start below the cover, so bring them into view.
    requestAnimationFrame(() => {
      const main = document.querySelector("main");
      window.scrollTo(0, target === "Gallery" && tab === "mine" && main ? main.offsetTop - (document.querySelector<HTMLElement>(".mast")?.offsetHeight ?? 0) : 0);
    });
  }
  const select = (id: string | null) => {
    setActivePerson(id);
    navigate("Gallery", id && section === "People" ? "mine" : "all");
  };
  const q = searchQuery.trim().toLowerCase();
  const names = new Map(people.map(p => [p.id, p.label]));
  const matches = new Set(matchedIds);
  const visible = (p: PortraitItem) => !veilEnabled || !!p.isPublic || matches.has(p.id);
  const inScope = portraits.filter(p => section !== "Favorites" || ids.includes(p.id));
  const all = q ? inScope.filter(p => [p.title, p.alt, p.exif.camera, p.exif.lens, ...p.faceIds.map(id => names.get(id))]
    .join(" ").toLowerCase().includes(q)) : inScope;
  const subsets = {
    all, mine: all.filter(p => matches.has(p.id)), solo: all.filter(p => !p.isGroup && (p.faceIds.length > 0 || p.faces?.length === 1)),
    group: all.filter(p => p.isGroup), locked: all.filter(p => !visible(p)), unlocked: all.filter(visible),
  };
  const counts = Object.fromEntries(Object.entries(subsets).map(([k, list]) => [k, list.length])) as Record<GalleryFilter, number>;
  const photos = subsets[filter];
  const selected = portraits.find(p => p.id === selectedPhotoId);
  const slideshow = photos.filter(visible);
  return (
    <>
      <Navbar open={setPanel} section={section} navigate={navigate}/>
      {section === "Gallery" && <HeroStage open={setPanel} canPlay={!!slideshow.length} play={() => {
        setPlaying(true); setSelectedPhotoId(slideshow[0].id);
      }}/>}
      <main className="wrap">
        {section === "Gallery" ? portraits.length > 0 && <Faces/> :
          <div className="section-title"><h1>{section}</h1>
            <p>{section === "People" ? (people.length ? "Choose someone to see their photos." : "Add someone, then find their photos by selfie or tag.") : "Your favorite photos on this device."}</p>
          </div>}
        {section === "People" ? <People select={select} open={setPanel} remove={forget}/> : (portraits.length > 0 || section === "Favorites") && <>
          {portraits.length > 0 && <BiometricControlBar counts={counts} spatial={spatial} changeLayout={setSpatial} open={setPanel}/>}
          {queryEmbedding && portraits.length > 0 && <div className="scan-status">
            <div className="scan-progress" role="status">
              {scan.pending && <progress max={scan.total} value={scan.scanned}/>}
              {scan.illustrated ? "Upload photos to search by face." :
                scan.pending ? "Checking faces · " + scan.scanned + " of " + scan.total + " photos" :
                matchedIds.length + (matchedIds.length === 1 ? " match" : " matches") + " for " + querySourceLabel}
              {!scan.pending && scan.failed > 0 && <span>{scan.failed} could not be checked. <button onClick={scan.retry}>Retry</button></span>}
            </div>
            <div className="row">
              {!scan.pending && <button onClick={() => setPanel("scan")}>Change</button>}
              {!scan.pending && filter === "mine" && <DownloadAll photos={photos} notify={setMessage}/>}
              <button onClick={() => { setActivePerson(null); setFilter("all"); }}>{scan.pending ? "Cancel" : "Clear search"}</button>
            </div>
          </div>}
          {activePersonId && !queryEmbedding && filter === "mine" && <div className="profile-note">
            Photos of {querySourceLabel}
            <button onClick={() => setPanel("scan")}>Change</button>
            <DownloadAll photos={photos} notify={setMessage}/>
          </div>}
          <div aria-live="polite" className="sr-only">{photos.length} results</div>
          <GalleryGrid key={[section, filter, q, portraits.length].join("-")} photos={photos} favorites={favorites} isMatching={scan.pending}
            emptyFavorites={section === "Favorites" && !inScope.length} spatial={spatial} open={setPanel}
            clear={() => navigate("Gallery")}/>
        </>}
      </main>
      <footer className="wrap"><ShieldCheck size={16}/>{portraits.length > 0 && (localAlbum ? "My uploads" : "Illustrated collection") + " · The veil is a visual preview. "}{localAlbum && saveState === "failed" ? "Your latest changes are not saved." : "Uploads are saved only in this browser."}</footer>
      {panel === "settings" && <Settings close={close} clearAll={clearAll} counts={counts}/>}
      {panel === "profiles" && <Dialog title="Switch profile" close={close}><People compact select={select} open={setPanel}/></Dialog>}
      {panel === "share" && <ShareGalleryModal close={close}/>}
      {(panel === "scan" || panel === "enroll" || panel === "upload") &&
        <UploadEnrollModal tab={panel} close={close} complete={(tab, notice) => {
          navigate("Gallery", tab); setMessage(notice);
        }}/>}
      {selected && <StudioLightbox photo={selected} photos={playing ? slideshow : photos} favorites={favorites}
        remove={remove} slideshow={playing} close={() => { setPlaying(false); setSelectedPhotoId(null); }}
        find={() => { setSelectedPhotoId(null); setPlaying(false); setPanel("scan"); }}/>}
      {message && <div className="toast" role="status">{message}</div>}
    </>
  );
}
