"use client";

import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight, Heart, ImageOff, LockKeyhole, Plus, Search, UserPlus, X } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { useGalleryStore, type PortraitItem } from "@/store/useGalleryStore";
import { Avatar } from "./Avatar";
import type { OpenPanel } from "./Navbar";

const GalleryScene = dynamic(() => import("./canvas/GalleryScene").then(m => m.GalleryScene), {
  ssr: false, loading: () => <div className="empty">Preparing 3D view…</div>,
});

export type Favorites = { ids: string[]; toggle: (id: string) => void };

export function FavoriteButton({ photo, favorites }: { photo: PortraitItem; favorites: Favorites }) {
  const liked = favorites.ids.includes(photo.id);
  return (
    <button className="heart icon" aria-label={liked ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={liked} onClick={() => favorites.toggle(photo.id)}>
      <Heart size={21} fill={liked ? "currentColor" : "none"}/>
    </button>
  );
}

export function GalleryGrid({ photos, spatial, isMatching, favorites, emptyFavorites, clear, open }: {
  photos: PortraitItem[]; isMatching: boolean; spatial: boolean; favorites: Favorites; emptyFavorites: boolean;
  clear: () => void; open: OpenPanel;
}) {
  const { veilEnabled, matchedIds, setSelectedPhotoId, retouchById, queryEmbedding, filter } = useGalleryStore();
  const [limit, setLimit] = useState(photos.length <= 30 ? 30 : 24);
  const [wallPage, setWallPage] = useState(0);
  const page = Math.min(wallPage, Math.max(0, Math.ceil(photos.length / 12) - 1));

  if (!photos.length && isMatching && filter === "mine") return <div className="empty">Matches will appear here as photos are checked.</div>;
  if (!photos.length) return (
    <div className="empty" role="status">
      {emptyFavorites ? <Heart/> : <ImageOff/>}
      <h2>{emptyFavorites ? "No favorites yet" : "No photos found"}</h2>
      <p>{emptyFavorites ? "Tap the heart on a photo to save it here." : filter === "mine" && queryEmbedding ? "Try a clearer selfie or adjust the face match distance in settings." : "Try a different search, profile or filter."}</p>
      <div className="row">
        <button className="btn secondary" onClick={clear}>Show all photos</button>
        {filter === "mine" && <button className="btn primary" onClick={() => open("scan")}>Try another selfie</button>}
      </div>
    </div>
  );
  if (spatial) return (
    <div className="wall">
      <GalleryScene portraits={photos.slice(page * 12, (page + 1) * 12)}/>
      <div className="row">
        <button className="icon" aria-label="Previous wall" disabled={!page} onClick={() => setWallPage(page - 1)}><ChevronLeft/></button>
        {page * 12 + 1}–{Math.min((page + 1) * 12, photos.length)} of {photos.length}
        <button className="icon" aria-label="Next wall" disabled={(page + 1) * 12 >= photos.length} onClick={() => setWallPage(page + 1)}><ChevronRight/></button>
      </div>
    </div>
  );
  return (
    <div>
      <div className={photos.length < 3 ? "tiles few" : "tiles"}>
        {photos.slice(0, limit).map((photo, i) => {
          const hidden = veilEnabled && !photo.isPublic && !matchedIds.includes(photo.id);
          const settings = retouchById[photo.id];
          return (
            <article key={photo.id} style={{ "--ratio": photo.ratio ?? 0.8 } as CSSProperties} className={hidden ? "veiled" : ""}>
              <button className={photo.isLocalUpload ? "tile local-tile" : "tile"} aria-label={hidden ? "Open veiled photo" : "Open " + photo.title}
                onClick={() => setSelectedPhotoId(photo.id)}>
                <img src={photo.url} alt={hidden ? "" : photo.alt ?? photo.title} loading={i < 8 ? "eager" : "lazy"}
                  style={!hidden && settings ? { filter: "brightness(" + (100 + settings.exposure) + "%) contrast(" + settings.contrast + "%) sepia(" + Math.max(0, settings.warmth) + "%)" } : undefined}/>
                {hidden ? <span className="frost"><LockKeyhole size={18}/>Veiled</span> :
                  <span className="caption">{photo.title}</span>}
              </button>
              {!hidden && <FavoriteButton photo={photo} favorites={favorites}/>}
            </article>
          );
        })}
      </div>
      {limit < photos.length && <div className="pagination row">
        <button className="btn secondary" onClick={() => setLimit(limit + 24)}><Plus size={18}/>Load more</button>
        <button className="btn text-btn" onClick={() => setLimit(photos.length)}>Show all {photos.length}</button>
      </div>}
    </div>
  );
}

export function People({ select, open, remove, compact = false }: {
  select: (id: string | null) => void; open: OpenPanel; remove?: (id: string, label: string) => void; compact?: boolean;
}) {
  const { localAlbum, people, portraits, activePersonId, queryEmbedding } = useGalleryStore();
  const [q, setQ] = useState("");
  const results = people.filter(p => p.label.toLowerCase().includes(q.toLowerCase().trim()));
  return (
    <section className={"directory" + (compact ? " compact" : "")}>
      <div className="row">
        {people.length > 0 && <label className="search"><Search size={18}/><input aria-label="Search people" type="search" placeholder="Search people…" value={q} onChange={e => setQ(e.target.value)}/></label>}
        <button className="btn primary" onClick={() => open("enroll")}><UserPlus size={17}/>Add person</button>
      </div>
      <div className="people-list">
        {compact && !q && people.length > 0 && <button className="person" aria-pressed={!queryEmbedding && !activePersonId} onClick={() => select(null)}>{localAlbum ? "My uploads" : "Guest preview"}</button>}
        {results.map(p => {
          const count = portraits.filter(item => item.faceIds.includes(p.id)).length;
          return (
            <div className="person-card" key={p.id}>
              <button className="person" aria-pressed={activePersonId === p.id} onClick={() => select(p.id)}>
                <Avatar person={p}/>
                <span>{p.label}<small>{count} tagged {count === 1 ? "photo" : "photos"}</small></span>
              </button>
              {remove && p.id.startsWith("custom-") && <button className="icon" aria-label={"Remove " + p.label} title={"Remove " + p.label}
                onClick={() => {
                  if (confirm("Remove " + p.label + "? " + (count ? "Their name comes off " + count + (count === 1 ? " photo." : " photos.") + " The photos stay in your gallery." : "No photos are affected."))) remove(p.id, p.label);
                }}><X size={18}/></button>}
            </div>
          );
        })}
        {!results.length && (compact || people.length > 0) && <p>{people.length ? "No matching people." : "Nobody added yet. Add yourself or a friend to find their photos."}</p>}
      </div>
    </section>
  );
}
