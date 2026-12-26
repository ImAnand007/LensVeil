"use client";

import { Canvas, useThree } from "@react-three/fiber";
import type { PortraitItem } from "@/store/useGalleryStore";
import { PortraitTileMesh } from "./PortraitTileMesh";

function Wall({ portraits }: { portraits: PortraitItem[] }) {
  const { width, height } = useThree(state => state.viewport);
  const count = portraits.length;
  const stepX = 1.82;
  const stepY = portraits.every(item => item.id.startsWith("alpine-")) ? 1.82 : 2.22;
  let cols = 1, scale = 0, bestScore = 0;
  // Favor larger tiles and complete rows as the viewport changes shape.
  for (let c = 1; c <= count; c++) {
    const r = Math.ceil(count / c);
    const size = Math.min(width / (c * stepX), height / (r * stepY), 1.7);
    const score = size * (0.86 + 0.14 * count / (c * r));
    if (score > bestScore) {
      bestScore = score;
      cols = c;
      scale = size;
    }
  }
  const rows = Math.ceil(count / cols);
  return (
    <group scale={scale * 0.95}>
      {portraits.map((item, i) => {
        const row = Math.floor(i / cols);
        const rowSize = Math.min(cols, count - row * cols);
        const offset = i % cols - (rowSize - 1) / 2;
        const bend = offset / Math.max(1, (cols - 1) / 2);
        const y = ((rows - 1) / 2 - row) * stepY;
        return (
          <group key={item.id} position={[offset * stepX, y, 0.22 * bend ** 2]} rotation={[0, -0.12 * bend, 0]}>
            <PortraitTileMesh item={item}/>
          </group>
        );
      })}
    </group>
  );
}

export function GalleryScene({ portraits }: { portraits: PortraitItem[] }) {
  return (
    <div className="h-[68vh] w-full">
      <Canvas camera={{ position: [0, 0, 9], fov: 45 }} dpr={[1, 1.5]}>
        <Wall portraits={portraits}/>
      </Canvas>
    </div>
  );
}
