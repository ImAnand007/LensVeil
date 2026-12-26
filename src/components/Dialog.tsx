"use client";

import { X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";

export function Dialog({ title, children, close, wide = false }: {
  title: string; children: ReactNode; close: () => void; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={ref} className={wide ? "viewer" : "panel"} aria-label={title}
      onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="dialog-body">
        <button className="icon close" aria-label={wide ? "Close studio viewer" : "Close modal"} onClick={close}><X size={20}/></button>
        {!wide && <h2>{title}</h2>}
        {children}
      </div>
    </dialog>
  );
}
