"use client";

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { provinces, getAllCoordinates } from "@/data/canadaProvinces";
import { samplePins, Pin, SENTIMENT_COLORS } from "@/data/pins";
import { computeNormalization, latLngToPosition } from "@/utils/geoProjection";

// Initialize the Lambert Conformal Conic projection normalization
computeNormalization(getAllCoordinates());
import ProvinceMesh from "./ProvinceMesh";
import CameraController from "./CameraController";
import ProviderConstellations from "./ProviderConstellations";
import ZoomTracker from "./ZoomTracker";
import LetterLayer from "./LetterLayer";
import LetterDropAnimation from "./LetterDropAnimation";
import BackgroundVignette from "./BackgroundVignette";
import LensRaycaster from "./LensRaycaster";
import PinClusterComputer, { type ClusterResult } from "@/hooks/usePinClusters";
import ClusterMarkers from "./ClusterMarkers";
import type { FilterState } from "./FilterPanel";
import type { StoryPinColorMode } from "./LetterLayer";

interface CanadaMapProps {
  flyToTarget: [number, number, number] | null;
  onCameraArrived?: () => void;
  onPinClick?: (pin: Pin) => void;
  userPins: Pin[];
  droppingPin: Pin | null;
  onDropComplete?: () => void;
  filter?: FilterState;
  onZoomChange?: (dist: number) => void;
  playEntry?: boolean;
  onEntryComplete?: () => void;
  isMobile?: boolean;
  isTouchDevice?: boolean;
  // Lens props
  lensActive?: boolean;
  lensScreenX?: number;
  lensScreenY?: number;
  lensRadiusPx?: number;
  lensThrottleMs?: number;
  onLensInsideChange?: (ids: Set<string>) => void;
  lensInsideIds?: Set<string>;
  lensCleanIds?: Set<string>;
  cleanRecordOnly?: boolean;
  // Story mode props
  storyActive?: boolean;
  storySlide?: number;
  storyHighlightedProvince?: string | null;
  storyProvinceColors?: Record<string, string>;
  storyPinColorMode?: StoryPinColorMode;
  storyPinOpacity?: number;
  // Micro-interaction props
  reducedMotion?: boolean;
  storyScrollProgress?: number;
  // Cluster drawer
  onClusterClick?: (cluster: import("@/hooks/usePinClusters").Cluster) => void;
}

function fsaToProvinceAbbr(fsa: string): string {
  const map: Record<string, string> = {
    A: "NL", B: "NS", C: "PE", E: "NB", G: "QC", H: "QC", J: "QC",
    K: "ON", L: "ON", M: "ON", N: "ON", P: "ON",
    R: "MB", S: "SK", T: "AB", V: "BC", X: "NT", Y: "YT",
  };
  return map[fsa[0]] ?? "";
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

// ─── Entry animation constants ───
// Layer 1: map group scale
const ENTRY_SCALE_START = 0.94;
const ENTRY_SCALE_DURATION = 1.5; // seconds

// Layer 4: pin cascade — randomized order, 40ms stagger, 300ms bounce
const PIN_ENTRY_START = 1.5; // seconds after mount
const PIN_ENTRY_STAGGER = 0.04; // seconds between each pin
const PIN_ENTRY_DURATION = 0.3; // seconds per pin bounce

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

// Animates the map group scale from 0.94→1.0 over 1.5s with cubic ease-out
function MapGroupAnimator({
  groupRef,
  playEntry,
}: {
  groupRef: React.RefObject<THREE.Group | null>;
  playEntry: boolean;
}) {
  const startTime = useRef(0);
  const done = useRef(!playEntry);

  useFrame(() => {
    if (done.current || !groupRef.current) return;
    if (startTime.current === 0) startTime.current = performance.now() / 1000;

    const elapsed = performance.now() / 1000 - startTime.current;
    const t = Math.min(elapsed / ENTRY_SCALE_DURATION, 1);
    const eased = easeOutCubic(t);
    const s = ENTRY_SCALE_START + (1 - ENTRY_SCALE_START) * eased;

    groupRef.current.scale.setScalar(s);

    if (t >= 1) {
      groupRef.current.scale.setScalar(1);
      done.current = true;
    }
  });

  return null;
}

// ─── Cursor tracking: raycast pointer onto Y=0 plane each frame ───
const _cursorRay = new THREE.Raycaster();
const _cursorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _cursorIntersect = new THREE.Vector3();
const _cursorNDC = new THREE.Vector2();

function CursorTracker({
  cursorRef,
  cursorActiveRef,
}: {
  cursorRef: React.RefObject<THREE.Vector3>;
  cursorActiveRef: React.RefObject<{ active: boolean }>;
}) {
  const { camera, gl } = useThree();
  const pointerRef = useRef({ x: 0, y: 0, moved: false });
  const listenerSet = useRef(false);

  useFrame(() => {
    // Set up pointer listeners once
    if (!listenerSet.current) {
      listenerSet.current = true;
      const dom = gl.domElement;
      dom.addEventListener("pointermove", (e: PointerEvent) => {
        const rect = dom.getBoundingClientRect();
        pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        pointerRef.current.moved = true;
      });
      dom.addEventListener("pointerleave", () => {
        cursorActiveRef.current!.active = false;
      });
    }

    if (!pointerRef.current.moved) return;
    _cursorNDC.set(pointerRef.current.x, pointerRef.current.y);
    _cursorRay.setFromCamera(_cursorNDC, camera);
    if (_cursorRay.ray.intersectPlane(_cursorPlane, _cursorIntersect)) {
      cursorRef.current!.copy(_cursorIntersect);
      cursorActiveRef.current!.active = true;
    }
  });

  return null;
}

// ─── Cursor shadow: faint circular shadow on map surface ───
const SHADOW_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SHADOW_FRAG = `
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - vec2(0.5)) * 2.0;
    float alpha = smoothstep(1.0, 0.0, d) * uOpacity;
    if (alpha < 0.001) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
  }
`;

function CursorShadow({
  cursorRef,
  cursorActiveRef,
  disabled,
}: {
  cursorRef: React.RefObject<THREE.Vector3>;
  cursorActiveRef: React.RefObject<{ active: boolean }>;
  disabled: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const smoothPos = useRef(new THREE.Vector3());
  const prevPos = useRef(new THREE.Vector3());
  const velocity = useRef(new THREE.Vector3());

  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    uniforms: { uOpacity: { value: 0.04 } },
    vertexShader: SHADOW_VERT,
    fragmentShader: SHADOW_FRAG,
  }), []);

  useFrame(() => {
    if (!meshRef.current || disabled) {
      if (meshRef.current) meshRef.current.visible = false;
      return;
    }
    if (!cursorActiveRef.current?.active) {
      meshRef.current.visible = false;
      return;
    }

    meshRef.current.visible = true;
    const target = cursorRef.current!;

    // Damped follow
    smoothPos.current.lerp(target, 0.12);

    // Velocity for stretch
    velocity.current.subVectors(smoothPos.current, prevPos.current);
    prevPos.current.copy(smoothPos.current);

    meshRef.current.position.set(smoothPos.current.x, 0.001, smoothPos.current.z);

    // Stretch along velocity direction
    const speed = velocity.current.length();
    const stretch = 1.0 + Math.min(speed * 2, 0.2);
    if (speed > 0.001) {
      const angle = Math.atan2(velocity.current.x, velocity.current.z);
      meshRef.current.rotation.set(-Math.PI / 2, 0, -angle);
      meshRef.current.scale.set(stretch, 1, 1);
    } else {
      // Relax back to circle
      meshRef.current.scale.lerp(new THREE.Vector3(1, 1, 1), 0.1);
    }
  });

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} visible={false} material={mat}>
      <circleGeometry args={[0.3, 24]} />
    </mesh>
  );
}

// ─── Ink-drop tap feedback: expanding rough-edged rings on map click ───
interface InkDrop {
  id: number;
  x: number;
  z: number;
  startTime: number;
}

function InkDropManager({
  disabled,
  storyActive,
}: {
  disabled: boolean;
  storyActive: boolean;
}) {
  const { camera, gl, scene } = useThree();
  const dropsRef = useRef<InkDrop[]>([]);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([null, null, null]);
  const nextId = useRef(0);
  const disabledRef = useRef(disabled);
  const storyActiveRef = useRef(storyActive);
  disabledRef.current = disabled;
  storyActiveRef.current = storyActive;

  // Listen for clicks on the canvas
  const listenerSet = useRef(false);
  useFrame(() => {
    if (!listenerSet.current) {
      listenerSet.current = true;
      gl.domElement.addEventListener("pointerdown", (e: PointerEvent) => {
        if (disabledRef.current || storyActiveRef.current) return;
        // Only primary button
        if (e.button !== 0) return;

        const rect = gl.domElement.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        _cursorNDC.set(nx, ny);
        _cursorRay.setFromCamera(_cursorNDC, camera);

        // Check if we hit any interactive object (letter, UI) — if so, skip
        const hits = _cursorRay.intersectObjects(scene.children, true);
        for (const hit of hits) {
          // Skip if it's a letter mesh (instancedMesh) or has userData.interactive
          if ((hit.object as THREE.InstancedMesh).isInstancedMesh) return;
          if (hit.object.userData?.interactive) return;
        }

        // Raycast to Y=0 plane
        if (_cursorRay.ray.intersectPlane(_cursorPlane, _cursorIntersect)) {
          const drop: InkDrop = {
            id: nextId.current++,
            x: _cursorIntersect.x,
            z: _cursorIntersect.z,
            startTime: performance.now() / 1000,
          };
          dropsRef.current.push(drop);
          // Max 3
          if (dropsRef.current.length > 3) dropsRef.current.shift();
        }
      });
    }

    // Animate active drops
    const now = performance.now() / 1000;
    const alive: InkDrop[] = [];
    for (let i = 0; i < dropsRef.current.length; i++) {
      const drop = dropsRef.current[i];
      const elapsed = now - drop.startTime;
      if (elapsed > 0.5) continue; // expired
      alive.push(drop);

      const mesh = meshRefs.current[i];
      if (!mesh) continue;

      const t = elapsed / 0.5; // 0→1
      const eased = 1 - Math.pow(1 - t, 2); // ease-out
      const radius = 0.01 + eased * 0.14;
      // Rough edge: sine perturbation
      const scale = radius / 0.15;

      mesh.visible = true;
      mesh.position.set(drop.x, 0.002, drop.z);
      mesh.scale.setScalar(scale);
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.08 * (1 - t);
    }
    dropsRef.current = alive;

    // Hide unused meshes
    for (let i = alive.length; i < 3; i++) {
      if (meshRefs.current[i]) meshRefs.current[i]!.visible = false;
    }
  });

  // Pre-create 3 ring meshes
  return (
    <>
      {[0, 1, 2].map((i) => (
        <mesh
          key={`inkdrop-${i}`}
          ref={(el) => { meshRefs.current[i] = el; }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <torusGeometry args={[0.12, 0.04, 8, 24]} />
          <meshBasicMaterial color="#1A1A18" transparent opacity={0.08} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

// ─── Post ripple: expanding ring on new post submission ───
function PostRipple({
  active,
  x,
  z,
  sentiment,
  onComplete,
}: {
  active: boolean;
  x: number;
  z: number;
  sentiment: number;
  onComplete: () => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const startTime = useRef(0);
  const done = useRef(false);

  const color = useMemo(() => {
    return SENTIMENT_COLORS[sentiment as keyof typeof SENTIMENT_COLORS] ?? "#4AADA1";
  }, [sentiment]);

  useFrame(() => {
    if (!active || done.current || !meshRef.current) return;
    if (startTime.current === 0) startTime.current = performance.now() / 1000;

    const elapsed = performance.now() / 1000 - startTime.current;
    const t = Math.min(elapsed / 1.2, 1); // 1200ms
    const eased = 1 - Math.pow(1 - t, 2);

    const radius = eased * 1.5;
    const scale = radius / 0.5; // base torus has radius 0.5
    const strokeScale = 1.5 - eased * 1.0; // thins as it expands

    meshRef.current.scale.set(scale, scale, strokeScale);
    meshRef.current.position.set(x, 0.003, z);
    (meshRef.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - t);

    if (t >= 1) {
      done.current = true;
      meshRef.current.visible = false;
      onComplete();
    }
  });

  if (!active) return null;

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.5, 0.015, 8, 48]} />
      <meshBasicMaterial color={color} transparent opacity={0.5} depthWrite={false} />
    </mesh>
  );
}

function Scene({
  flyToTarget,
  onCameraArrived,
  onPinClick,
  userPins,
  droppingPin,
  onDropComplete,
  filter,
  onZoomChange,
  playEntry,
  onEntryComplete,
  isMobile = false,
  isTouchDevice = false,
  lensActive = false,
  lensScreenX = 0,
  lensScreenY = 0,
  lensRadiusPx = 120,
  lensThrottleMs = 100,
  onLensInsideChange,
  lensInsideIds,
  lensCleanIds,
  cleanRecordOnly = false,
  storyActive = false,
  storySlide,
  storyHighlightedProvince,
  storyProvinceColors,
  storyPinColorMode,
  storyPinOpacity,
  reducedMotion = false,
  storyScrollProgress = 0,
  onClusterClick: onClusterClickProp,
}: CanadaMapProps) {
  const [pinOpacity, setPinOpacity] = useState(0.5);
  const [dotOpacity, setDotOpacity] = useState(0.5);
  const [zoomDist, setZoomDist] = useState(15);

  // Clustering state
  const [clusterResult, setClusterResult] = useState<ClusterResult>({ clusters: [], soloIds: new Set() });
  const [localFlyTarget, setLocalFlyTarget] = useState<[number, number, number] | null>(null);

  // Entry elapsed time in seconds (driven by useFrame, shared with children)
  const [entryElapsed, setEntryElapsed] = useState(playEntry ? 0 : 999);

  // Ref for the map group that gets scale-animated
  const mapGroupRef = useRef<THREE.Group>(null);

  // Track entry timing
  const entryStartTime = useRef(0);
  const entryDone = useRef(!playEntry);

  // Cursor tracking for micro-interactions (shared ref between CursorTracker + LetterLayer + CursorShadow)
  const cursorMapPos = useRef(new THREE.Vector3());
  const cursorActive = useRef({ active: false });

  // Post ripple state
  const [postRipple, setPostRipple] = useState<{ x: number; z: number; sentiment: number } | null>(null);

  const handleZoomChange = useCallback((pin: number, dot: number, dist: number) => {
    setPinOpacity(pin);
    setDotOpacity(dot);
    setZoomDist(dist);
    onZoomChange?.(dist);
  }, [onZoomChange]);

  const allPins = useMemo(() => [...samplePins, ...userPins], [userPins]);

  const selectedProviders = filter?.selectedProviders ?? new Set<string>();
  const hasProviderFilter = selectedProviders.size > 0;

  const constellationPins = useMemo(() => {
    if (!hasProviderFilter) return allPins;
    return allPins.filter((p) => selectedProviders.has(p.provider));
  }, [allPins, hasProviderFilter, selectedProviders]);

  const provinceStatsMap = useMemo(() => {
    const map = new Map<string, { postCount: number; changes: number[] }>();
    for (const pin of allPins) {
      const abbr = fsaToProvinceAbbr(pin.postalCode);
      if (!abbr) continue;
      const existing = map.get(abbr) ?? { postCount: 0, changes: [] };
      existing.postCount++;
      existing.changes.push(pin.percentageChange);
      map.set(abbr, existing);
    }
    const result = new Map<string, { postCount: number; medianPct: number }>();
    for (const [abbr, data] of map) {
      result.set(abbr, { postCount: data.postCount, medianPct: median(data.changes) });
    }
    return result;
  }, [allPins]);

  const showAggregate = zoomDist > 10;

  // Province border flash: track which province cursor is over, flash on crossing
  const hoveredProvinceRef = useRef<string | null>(null);
  const [borderFlashes, setBorderFlashes] = useState<Record<string, number>>({});

  const handleProvinceHover = useCallback((abbr: string, isHovered: boolean) => {
    if (reducedMotion || storyActive || isMobile) return;
    if (isHovered) {
      const prev = hoveredProvinceRef.current;
      if (prev && prev !== abbr) {
        // Crossed a boundary — flash the province we're leaving
        setBorderFlashes((f) => ({ ...f, [prev]: (f[prev] ?? 0) + 1 }));
      }
      hoveredProvinceRef.current = abbr;
    }
  }, [reducedMotion, storyActive, isMobile]);

  // Cluster click: open drawer (if handler provided) or fly to dissolve
  const handleClusterClick = useCallback((cluster: import("@/hooks/usePinClusters").Cluster) => {
    if (onClusterClickProp) {
      onClusterClickProp(cluster);
    } else {
      setLocalFlyTarget(cluster.centroidWorld);
    }
  }, [onClusterClickProp]);

  // Drive entry elapsed time + call onEntryComplete when all letters finish
  useFrame(() => {
    if (entryDone.current) return;
    if (entryStartTime.current === 0) entryStartTime.current = performance.now() / 1000;

    const elapsed = performance.now() / 1000 - entryStartTime.current;
    setEntryElapsed(elapsed);

    // All pins done: start + numPins * stagger + bounce duration
    const totalTime = PIN_ENTRY_START + allPins.length * PIN_ENTRY_STAGGER + PIN_ENTRY_DURATION;
    if (elapsed >= totalTime) {
      entryDone.current = true;
      setEntryElapsed(999);
      onEntryComplete?.();
    }
  });

  return (
    <>
      <BackgroundVignette />

      <ambientLight intensity={0.8} />
      <directionalLight position={[5, 10, 5]} intensity={0.4} />

      <CameraController
        target={localFlyTarget ?? flyToTarget}
        onArrived={() => { setLocalFlyTarget(null); onCameraArrived?.(); }}
        isMobile={isMobile}
        storyActive={storyActive}
        storyCameraPosition={
          storyActive
            ? storySlide === 2
              ? (isMobile ? [0, 17, -11] : [0, 14, -8]) // More overhead for choropleth
              : storySlide === 3 || storySlide === 4 || storySlide === 5
                ? (isMobile ? [0, 15.6, -13] : [0, 12, -10]) // Default angle for pins
                : (isMobile ? [0, 15.6, -13] : [0, 12, -10]) // National default
            : null
        }
      />
      <ZoomTracker onZoomChange={handleZoomChange} />

      {/* Clustering: screen-space grouping, throttled to 200ms */}
      <PinClusterComputer
        pins={allPins}
        disabled={!!playEntry && entryElapsed < 999}
        lensInsideIds={lensActive ? lensInsideIds : undefined}
        onChange={setClusterResult}
      />

      {/* Cursor tracking for micro-interactions — desktop only */}
      {!isTouchDevice && !reducedMotion && (
        <CursorTracker cursorRef={cursorMapPos} cursorActiveRef={cursorActive} />
      )}

      {/* Cursor shadow — desktop only, not during story mode */}
      {!isTouchDevice && (
        <CursorShadow
          cursorRef={cursorMapPos}
          cursorActiveRef={cursorActive}
          disabled={reducedMotion || storyActive || isTouchDevice}
        />
      )}

      {/* Ink-drop tap feedback */}
      {!reducedMotion && (
        <InkDropManager disabled={reducedMotion} storyActive={storyActive} />
      )}

      {/* Post ripple — on new submission */}
      <PostRipple
        active={!!postRipple && !reducedMotion}
        x={postRipple?.x ?? 0}
        z={postRipple?.z ?? 0}
        sentiment={postRipple?.sentiment ?? 1}
        onComplete={() => setPostRipple(null)}
      />

      {/* Lens raycaster — runs inside the scene for camera access */}
      {lensActive && onLensInsideChange && (
        <LensRaycaster
          pins={allPins}
          lensActive={lensActive}
          lensScreenX={lensScreenX}
          lensScreenY={lensScreenY}
          lensRadiusPx={lensRadiusPx}
          throttleMs={lensThrottleMs}
          onInsidePinsChange={onLensInsideChange}
        />
      )}

      {/* Map group — scale-animated during entry */}
      <group ref={mapGroupRef} scale={playEntry ? ENTRY_SCALE_START : 1}>
        <MapGroupAnimator groupRef={mapGroupRef} playEntry={!!playEntry} />

        {provinces.map((province) => (
          <ProvinceMesh
            key={province.id}
            province={province}
            provinceStats={provinceStatsMap.get(province.abbr) ?? null}
            showAggregate={showAggregate}
            isMobile={isMobile}
            zoomDist={zoomDist}
            storyHighlighted={storyHighlightedProvince === province.abbr}
            storyOverrideColor={storyProvinceColors?.[province.abbr] ?? null}
            storyOverrideAmount={storyActive && storyProvinceColors ? 1 : 0}
            borderFlashTrigger={borderFlashes[province.abbr] ?? 0}
            onHoverChange={handleProvinceHover}
          />
        ))}

        <LetterLayer
          pins={allPins}
          pinOpacity={storyActive ? (storyPinOpacity ?? 0) : 1}
          onPinClick={storyActive ? undefined : onPinClick}
          selectedProviders={selectedProviders}
          isTouchDevice={isTouchDevice}
          entryElapsed={playEntry ? entryElapsed : undefined}
          soloIds={clusterResult.soloIds}
          lensActive={lensActive}
          lensInsideIds={lensInsideIds}
          lensCleanIds={lensCleanIds}
          cleanRecordOnly={cleanRecordOnly}
          storyActive={storyActive}
          storyPinOpacity={storyPinOpacity}
          storyPinColorMode={storyPinColorMode}
          storyHighlightedProvince={storyHighlightedProvince}
          cursorMapPos={!isTouchDevice && !reducedMotion ? cursorMapPos : undefined}
          cursorActive={!isTouchDevice && !reducedMotion ? cursorActive : undefined}
        />

        {/* Cluster markers — HTML badges for dense pin groups */}
        <ClusterMarkers
          clusters={clusterResult.clusters}
          onClusterClick={handleClusterClick}
          opacity={storyActive ? (storyPinOpacity ?? 0) : 1}
          isTouchDevice={isTouchDevice}
          isMobile={isMobile}
          storyPinColorMode={storyPinColorMode}
        />

        <ProviderConstellations pins={constellationPins} opacity={pinOpacity} />

        {droppingPin && (
          <LetterDropAnimation pin={droppingPin} onComplete={() => {
            // Trigger post ripple at landing position
            if (!reducedMotion) {
              const [px, , pz] = latLngToPosition(droppingPin.coordinates[0], droppingPin.coordinates[1]);
              setPostRipple({ x: px, z: pz, sentiment: droppingPin.sentiment });
            }
            onDropComplete?.();
          }} />
        )}
      </group>
    </>
  );
}

export default function CanadaMap(props: CanadaMapProps) {
  const { isMobile = false, storyActive = false } = props;

  // "Use Ctrl + scroll to tilt" tooltip — shown once per session on first non-ctrl scroll
  const [tiltHint, setTiltHint] = useState<{ x: number; y: number } | null>(null);
  const tiltHintTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isMobile || storyActive) return;
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("rateshock-tilt-hint-seen")) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return; // ctrl+scroll = tilt, don't show hint
      if (sessionStorage.getItem("rateshock-tilt-hint-seen")) return;

      sessionStorage.setItem("rateshock-tilt-hint-seen", "1");
      setTiltHint({ x: e.clientX, y: e.clientY });

      if (tiltHintTimeout.current) clearTimeout(tiltHintTimeout.current);
      tiltHintTimeout.current = setTimeout(() => setTiltHint(null), 2000);
    };

    window.addEventListener("wheel", handleWheel, { passive: true });
    return () => {
      window.removeEventListener("wheel", handleWheel);
      if (tiltHintTimeout.current) clearTimeout(tiltHintTimeout.current);
    };
  }, [isMobile, storyActive]);

  return (
    <>
      <Canvas
        style={{ position: "absolute", inset: 0, zIndex: 1 }}
        gl={{ antialias: true, alpha: false }}
        camera={{
          fov: 45,
          near: 0.1,
          far: 100,
          position: isMobile ? [0, 15.6, -13] : [0, 12, -10],
          up: [0, 1, 0],
        }}
        dpr={isMobile ? [1, 1.5] : [1, 2]}
        onCreated={({ gl, camera }) => {
          gl.setClearColor("#F7F5F2");
          camera.up.set(0, 1, 0);
          camera.lookAt(-1, 0, 0);
          camera.updateProjectionMatrix();
        }}
      >
        <Scene {...props} />
      </Canvas>

      {/* Ctrl+scroll tilt hint tooltip */}
      {tiltHint && (
        <div
          style={{
            position: "fixed",
            left: tiltHint.x,
            top: tiltHint.y - 40,
            transform: "translateX(-50%)",
            background: "rgba(0,0,0,0.7)",
            color: "#fff",
            fontFamily: "var(--font-sans)",
            fontSize: "12px",
            fontWeight: 500,
            padding: "6px 12px",
            borderRadius: "var(--radius-pill, 20px)",
            whiteSpace: "nowrap",
            pointerEvents: "none",
            zIndex: 100,
            opacity: tiltHint ? 1 : 0,
            transition: "opacity 300ms ease",
          }}
        >
          Use Ctrl + scroll to tilt the map
        </div>
      )}
    </>
  );
}
