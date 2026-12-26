"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { biometricFrostFragment, biometricFrostVertex } from "@/shaders/biometricFrostShader";
import { useGalleryStore, type PortraitItem } from "@/store/useGalleryStore";

export function PortraitTileMesh({ item }: { item: PortraitItem }) {
  const height = item.id.startsWith("alpine-") ? 1.6 : 2;
  const { themeMode, veilEnabled, unlockProgress, matchedIds, setSelectedPortraitId } = useGalleryStore();
  const isMatched = !veilEnabled || item.isPublic || matchedIds.includes(item.id) ? 1 : 0;

  const mesh = useRef<THREE.Mesh>(null);
  const hovered = useRef(false);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: biometricFrostVertex,
        fragmentShader: biometricFrostFragment,
        uniforms: {
          uTexture: { value: new THREE.Texture() },
          uCrop: { value: new THREE.Vector2(1, 1) },
          uTime: { value: 0 },
          uThemeMix: { value: 0 },
          uUnlockProgress: { value: 0 },
          uIsMatched: { value: 0 },
        },
      }),
    []
  );

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    let active = true;
    loader.load(item.url, (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      material.uniforms.uTexture.value.dispose();
      material.uniforms.uTexture.value = tex;
      const ratio = (tex.image.width / tex.image.height) / (1.6 / height);
      material.uniforms.uCrop.value.set(Math.min(1, 1 / ratio), Math.min(1, ratio));
    });
    return () => {
      active = false;
      material.uniforms.uTexture.value.dispose();
      material.dispose();
    };
  }, [item.url, height, material]);

  useFrame((_, delta) => {
    if (mesh.current) {
      const target = hovered.current ? .36 : 0;
      mesh.current.position.z = THREE.MathUtils.damp(mesh.current.position.z, target, 9, delta);
      mesh.current.rotation.y = -mesh.current.position.z * 0.22;
    }
    const targetMix = themeMode === "light" ? 1 : 0;
    material.uniforms.uTime.value += delta;
    material.uniforms.uThemeMix.value = THREE.MathUtils.damp(
      material.uniforms.uThemeMix.value,
      targetMix,
      6,
      delta
    );
    material.uniforms.uUnlockProgress.value = THREE.MathUtils.damp(
      material.uniforms.uUnlockProgress.value,
      unlockProgress,
      5,
      delta
    );
    material.uniforms.uIsMatched.value = THREE.MathUtils.damp(
      material.uniforms.uIsMatched.value,
      isMatched,
      6,
      delta
    );
  });

  return (
    <mesh ref={mesh}
      onPointerEnter={() => { hovered.current = true; }} onPointerLeave={() => { hovered.current = false; }} material={material} onClick={() => setSelectedPortraitId(item.id)}>
      <planeGeometry args={[1.6, height]} />
    </mesh>
  );
}
