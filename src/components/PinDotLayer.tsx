"use client";

import { useRef, useMemo, useEffect } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Pin, SENTIMENT_COLORS } from "@/data/pins";
import { getProviderColor } from "@/data/providerColors";
import { latLngToPosition } from "@/utils/geoProjection";
import type { ColorMode } from "./FilterPanel";

interface PinDotLayerProps {
  pins: Pin[];
  opacity: number; // driven by zoom crossfade
  colorMode?: ColorMode;
  selectedProviders?: Set<string>;
  entryElapsed?: number; // seconds since entry start, undefined = fully visible
  disableShimmer?: boolean; // skip per-dot shimmer on mobile for performance
}

const DOT_RADIUS = 0.025;
const DOT_Y = 0.08;

// Dots fade in collectively starting at 1.5s over 0.5s
const DOT_ENTRY_START = 1.5; // seconds
const DOT_ENTRY_DURATION = 0.5; // seconds

// Shared geometry — flat circle facing up
const dotGeometry = new THREE.CircleGeometry(DOT_RADIUS, 12);
dotGeometry.rotateX(-Math.PI / 2);

// ─── Custom shader for per-instance shimmer (GPU-driven) ───
const dotVertexShader = `
  attribute float aPhase;
  varying vec3 vColor;
  varying float vPhase;

  void main() {
    vColor = instanceColor;
    vPhase = aPhase;
    // Apply instance matrix (position + scale from InstancedMesh)
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const dotFragmentShader = `
  uniform float uOpacity;
  uniform float uTime;
  uniform float uEntryReveal;
  varying vec3 vColor;
  varying float vPhase;

  void main() {
    // Per-dot shimmer: ~10-15% amplitude, ~2s cycle
    float shimmer = 1.0 + sin(uTime * 3.14159 + vPhase) * 0.12;
    float alpha = uOpacity * shimmer * uEntryReveal;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

// Simplified fragment shader without shimmer for mobile
const dotFragmentShaderSimple = `
  uniform float uOpacity;
  uniform float uTime;
  uniform float uEntryReveal;
  varying vec3 vColor;
  varying float vPhase;

  void main() {
    float alpha = uOpacity * uEntryReveal;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export default function PinDotLayer({
  pins,
  opacity,
  colorMode = "sentiment",
  selectedProviders,
  entryElapsed,
  disableShimmer = false,
}: PinDotLayerProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const currentOpacity = useRef(opacity);

  const hasProviderFilter = selectedProviders ? selectedProviders.size > 0 : false;

  // Pre-compute per-instance phase offsets (stable across frames)
  const phases = useMemo(() => {
    const arr = new Float32Array(pins.length);
    for (let i = 0; i < pins.length; i++) {
      // Pseudorandom phase from pin index — spread across full 2π
      arr[i] = ((i * 2.39996 + (i * 17) % 31) % (Math.PI * 2));
    }
    return arr;
  }, [pins.length]);

  // Custom shader material — use simple version on mobile
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: dotVertexShader,
      fragmentShader: disableShimmer ? dotFragmentShaderSimple : dotFragmentShader,
      uniforms: {
        uOpacity: { value: opacity },
        uTime: { value: 0 },
        uEntryReveal: { value: 1 },
      },
    });
  }, [disableShimmer]);

  // Attach the per-instance phase attribute once mesh + geometry are ready
  useEffect(() => {
    if (!meshRef.current) return;
    const geo = meshRef.current.geometry;
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
  }, [phases]);

  // GPU time + opacity update; JS-side instance transforms for position/dimming
  useFrame((state) => {
    if (!meshRef.current || !matRef.current) return;

    // Drive shader uniforms
    matRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    currentOpacity.current += (opacity - currentOpacity.current) * 0.1;
    matRef.current.uniforms.uOpacity.value = currentOpacity.current;

    // Entry reveal: dots fade in starting at 1.5s over 0.5s
    const reveal = entryElapsed === undefined || entryElapsed >= 999
      ? 1
      : Math.max(0, Math.min(1, (entryElapsed - DOT_ENTRY_START) / DOT_ENTRY_DURATION));
    matRef.current.uniforms.uEntryReveal.value = reveal;

    // Update instance transforms and colors
    const tempMatrix = new THREE.Matrix4();
    const tempColor = new THREE.Color();

    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      const [x, , z] = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);

      const dimmed = hasProviderFilter && selectedProviders && !selectedProviders.has(pin.provider);
      const scale = dimmed ? 0.3 : 1.0;

      tempMatrix.makeTranslation(x, DOT_Y, z);
      tempMatrix.scale(new THREE.Vector3(scale, scale, scale));
      meshRef.current.setMatrixAt(i, tempMatrix);

      // Color by mode
      const hex = colorMode === "provider"
        ? getProviderColor(pin.provider)
        : SENTIMENT_COLORS[pin.sentiment];
      tempColor.set(hex);
      if (dimmed) tempColor.multiplyScalar(0.4);
      meshRef.current.setColorAt(i, tempColor);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  });

  if (opacity < 0.01 || pins.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[dotGeometry, material, pins.length]}
      frustumCulled={false}
    >
      <primitive object={material} ref={matRef} attach="material" />
    </instancedMesh>
  );
}
