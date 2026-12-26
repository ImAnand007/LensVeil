"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { ChevronDown, Download, Heart, LayoutGrid, Moon, Share2, Sun, Upload, UserRound, Users } from "lucide-react";
import { useGalleryStore } from "@/store/useGalleryStore";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";

export type Section = "Gallery" | "Favorites" | "People";
export type Panel = "upload" | "enroll" | "scan" | "share" | "profiles" | "settings";
export type OpenPanel = (panel: Panel) => void;

export function Navbar({ section, navigate, open }: {
  section: Section; navigate: (name: Section) => void; open: OpenPanel;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const { localAlbum, portraits, activePersonId, people, querySourceLabel, setThemeMode } = useGalleryStore();
  const profile = people.find(p => p.id === activePersonId);
  useEffect(() => {
    setThemeMode(resolvedTheme === "light" ? "light" : "dark");
  }, [resolvedTheme, setThemeMode]);
  return (
    <header className="mast">
      <div className="wrap mast-inner">
        <button className="brand" aria-label="LensVeil home" onClick={() => navigate("Gallery")}><Logo/>LensVeil</button>
        <nav aria-label="Main">
          {([["Gallery", LayoutGrid], ["Favorites", Heart], ["People", Users]] as const).map(([label, Icon]) =>
            <button key={label} onClick={() => navigate(label)} aria-current={section === label ? "page" : undefined}>
              <Icon size={21}/>{label}
            </button>
          )}
        </nav>
        <div className="mast-actions">
          <button className="icon" aria-label="Toggle light and dark theme" title="Change theme"
            onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}>
            <Sun size={21}/><Moon size={20}/>
          </button>
          <button className="btn secondary" aria-label="Upload" onClick={() => open("upload")}><Upload size={17}/><span>Upload</span></button>
          {portraits.length > 0 && <button className="btn secondary" aria-label={localAlbum ? "Export" : "Share"} onClick={() => open("share")}>
            {localAlbum ? <Download size={17}/> : <Share2 size={17}/>}<span>{localAlbum ? "Export" : "Share"}</span></button>}
          <button className="account" aria-label={"Switch profile, " + querySourceLabel} title={querySourceLabel} onClick={() => open("profiles")}>
            {profile ? <Avatar person={profile}/> : <span className="avatar"><UserRound size={19}/></span>}
            <ChevronDown size={15}/>
          </button>
        </div>
      </div>
    </header>
  );
}
