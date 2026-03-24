"use client";

import { useRef, useMemo, useState, useEffect } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { Pin, SENTIMENT_COLORS } from "@/data/pins";
import { latLngToPosition } from "@/utils/geoProjection";
import { getProviderColor } from "@/data/providerColors";

// ─── FSA → province mapping for story province filtering ────────────

const FSA_TO_PROV: Record<string, string> = {
  A: "NL", B: "NS", C: "PE", E: "NB", G: "QC", H: "QC", J: "QC",
  K: "ON", L: "ON", M: "ON", N: "ON", P: "ON",
  R: "MB", S: "SK", T: "AB", V: "BC", X: "NT", Y: "YT",
};

// ─── Action → color for story slide 5 ──────────────────────────────

const ACTION_COLORS: Record<string, string> = {
  "Staying": "#AAAAAA",
  "Considering switching": "#D4A843",
  "Actively shopping": "#D97A3E",
  "Already switched": "#4AADA1",
};

// ─── Types ───────────────────────────────────────────────────────────

export type StoryPinColorMode = "sentiment" | "provider" | "action" | "clean-split" | null;

interface LetterLayerProps {
  pins: Pin[];
  pinOpacity: number;
  onPinClick?: (pin: Pin) => void;
  selectedProviders?: Set<string>;
  isTouchDevice?: boolean;
  entryElapsed?: number;
  soloIds?: Set<string>;
  // Lens props
  lensActive?: boolean;
  lensInsideIds?: Set<string>;
  lensCleanIds?: Set<string>;
  cleanRecordOnly?: boolean;
  // Story mode props
  storyActive?: boolean;
  storyPinOpacity?: number;
  storyPinColorMode?: StoryPinColorMode;
  storyHighlightedProvince?: string | null;
  // Cursor tracking for letter rustle (desktop only)
  cursorMapPos?: React.RefObject<THREE.Vector3>;
  cursorActive?: React.RefObject<{ active: boolean }>;
}

// ─── Constants ───────────────────────────────────────────────────────

const LETTER_W = 0.06;
const LETTER_H = 0.075;
const MAP_Y = 0.003;
const FOLD_ANGLE = (10 * Math.PI) / 180; // 10° tilt → 170° fold

const ATLAS_SIZE = 1024;
const CELL_W = 128;
const CELL_H = 164;
const ATLAS_COLS = Math.floor(ATLAS_SIZE / CELL_W);
const ATLAS_ROWS = Math.floor(ATLAS_SIZE / CELL_H);
const MAX_CELLS = ATLAS_COLS * ATLAS_ROWS;

// Entry cascade — must match CanadaMap constants
const ENTRY_START = 1.5;
const ENTRY_STAGGER = 0.04;
const ENTRY_DURATION = 0.3;

const HOVER_LIFT = 0.02;
const HOVER_TILT = 0.087; // ~5°
const STRIP_W_RATIO = 0.08;

// ─── Helpers ─────────────────────────────────────────────────────────

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = ((h << 5) - h + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function truncate(text: string, max: number) {
  return text.length <= max ? text : text.slice(0, max).trimEnd() + "\u2026";
}

function easeOutBack(t: number) {
  const c1 = 2.5, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// ─── Simple paper shader (no crumple, just atlas + diffuse) ─────────

const PAPER_VERT = /* glsl */ `
attribute vec4 aAtlasOffset;
attribute float aOpacity;

varying vec2 vAtlasUv;
varying float vOpacity;
varying vec3 vNormal;

void main() {
  vAtlasUv = aAtlasOffset.xy + uv * aAtlasOffset.zw;
  vOpacity = aOpacity;
  vec4 worldPos = instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * worldPos;
  vNormal = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
}
`;

const PAPER_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uOpacity;

varying vec2 vAtlasUv;
varying float vOpacity;
varying vec3 vNormal;

void main() {
  vec3 n = gl_FrontFacing ? vNormal : -vNormal;
  vec3 lightDir = normalize(vec3(0.3, 1.0, 0.3));
  float diff = max(dot(normalize(n), lightDir), 0.0);
  float lighting = 0.65 + diff * 0.35;

  vec3 paper = vec3(0.949, 0.941, 0.918); // #F2F0EA
  vec4 tex = texture2D(uAtlas, vAtlasUv);
  vec3 color = paper * tex.rgb * lighting;

  float alpha = uOpacity * vOpacity;
  if (alpha < 0.001) discard;
  gl_FragColor = vec4(color, alpha);
}
`;

// ─── Sentiment strip shader (instanceColor + diffuse) ────────────────

const STRIP_VERT = /* glsl */ `
attribute float aOpacity;

varying float vOpacity;
varying vec3 vNormal;
varying vec3 vColor;

void main() {
  vColor = instanceColor;
  vOpacity = aOpacity;
  vec4 worldPos = instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * worldPos;
  vNormal = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
}
`;

const STRIP_FRAG = /* glsl */ `
uniform float uOpacity;

varying float vOpacity;
varying vec3 vNormal;
varying vec3 vColor;

void main() {
  vec3 n = gl_FrontFacing ? vNormal : -vNormal;
  vec3 lightDir = normalize(vec3(0.3, 1.0, 0.3));
  float diff = max(dot(normalize(n), lightDir), 0.0);
  float lighting = 0.65 + diff * 0.35;

  float alpha = uOpacity * vOpacity;
  if (alpha < 0.001) discard;
  gl_FragColor = vec4(vColor * lighting, alpha);
}
`;

// ─── Geometry: flat letter with single fold ──────────────────────────

function buildFoldedLetterGeo(): THREE.BufferGeometry {
  const w2 = LETTER_W / 2;
  const h2 = LETTER_H / 2;
  // Top half tilts up by FOLD_ANGLE relative to bottom half
  const foldY = h2 * Math.sin(FOLD_ANGLE);
  const foldZ = h2 * Math.cos(FOLD_ANGLE);

  // 6 vertices: bottom edge, fold line, top edge (tilted)
  const positions = new Float32Array([
    -w2, 0, -h2,       // 0: bottom-left
     w2, 0, -h2,       // 1: bottom-right
    -w2, 0,  0,         // 2: fold-left
     w2, 0,  0,         // 3: fold-right
    -w2, foldY, foldZ,  // 4: top-left (tilted)
     w2, foldY, foldZ,  // 5: top-right (tilted)
  ]);

  const uvs = new Float32Array([
    0, 0,  1, 0,  0, 0.5,  1, 0.5,  0, 1,  1, 1,
  ]);

  // Two quads (4 triangles), CCW winding for upward normals
  const indices = new Uint16Array([
    0, 2, 1,  1, 2, 3,  // bottom half
    2, 4, 3,  3, 4, 5,  // top half
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

// ─── Geometry: sentiment strip (left edge, mirrors fold) ─────────────

function buildStripGeo(): THREE.BufferGeometry {
  const sw = LETTER_W * STRIP_W_RATIO;
  const w2 = LETTER_W / 2;
  const h2 = LETTER_H / 2;
  const foldY = h2 * Math.sin(FOLD_ANGLE);
  const foldZ = h2 * Math.cos(FOLD_ANGLE);
  const yOff = 0.0005; // above paper to prevent z-fighting

  const positions = new Float32Array([
    -w2,      yOff,          -h2,
    -w2 + sw, yOff,          -h2,
    -w2,      yOff,           0,
    -w2 + sw, yOff,           0,
    -w2,      foldY + yOff,   foldZ,
    -w2 + sw, foldY + yOff,   foldZ,
  ]);

  const uvs = new Float32Array([
    0, 0,  1, 0,  0, 0.5,  1, 0.5,  0, 1,  1, 1,
  ]);

  const indices = new Uint16Array([
    0, 2, 1,  1, 2, 3,
    2, 4, 3,  3, 4, 5,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

// ─── Texture atlas (percentage watermark + verified stamp) ───────────

function buildTextureAtlas(pins: Pin[]) {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext("2d")!;

  // White base — multiplied by paper color in shader
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  const cellMap = new Map<string, [number, number, number, number]>();
  let nextCell = 0;

  for (const pin of pins) {
    const key = `${pin.percentageChange}_${pin.verified}`;
    if (cellMap.has(key) || nextCell >= MAX_CELLS) continue;

    const col = nextCell % ATLAS_COLS;
    const row = Math.floor(nextCell / ATLAS_COLS);
    nextCell++;

    const cx = col * CELL_W;
    const cy = row * CELL_H;

    // Percentage watermark at ~60% height
    ctx.save();
    ctx.font = "bold 28px 'JetBrains Mono','Courier New',monospace";
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`+${pin.percentageChange}%`, cx + CELL_W / 2, cy + CELL_H * 0.6);

    // Verified stamp
    if (pin.verified) {
      const sx = cx + CELL_W * 0.72;
      const sy = cy + CELL_H * 0.75;
      ctx.beginPath();
      ctx.arc(sx, sy, 24, 0, Math.PI * 2);
      ctx.strokeStyle = "#4AADA1";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = "bold 6px 'Inter',Arial,sans-serif";
      ctx.fillStyle = "#4AADA1";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("VERIFIED", sx, sy);
    }
    ctx.restore();

    const uOff = col * (CELL_W / ATLAS_SIZE);
    const vOff = 1 - (row + 1) * (CELL_H / ATLAS_SIZE);
    cellMap.set(key, [uOff, vOff, CELL_W / ATLAS_SIZE, CELL_H / ATLAS_SIZE]);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;

  const getUV = (pct: number, verified: boolean): [number, number, number, number] =>
    cellMap.get(`${pct}_${verified}`) ?? [0, 0, CELL_W / ATLAS_SIZE, CELL_H / ATLAS_SIZE];

  return { texture, getUV };
}

// ─── Tooltip verified icon ───────────────────────────────────────────

function ShieldIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" style={{ display: "inline-block", verticalAlign: "middle", marginRight: 2 }}>
      <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="#4AADA1" fillOpacity={0.8} />
      <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ─── Component ───────────────────────────────────────────────────────

export default function LetterLayer({
  pins,
  pinOpacity,
  onPinClick,
  selectedProviders,
  isTouchDevice = false,
  entryElapsed,
  soloIds,
  lensActive = false,
  lensInsideIds,
  lensCleanIds,
  cleanRecordOnly = false,
  storyActive = false,
  storyPinOpacity,
  storyPinColorMode,
  storyHighlightedProvince,
  cursorMapPos,
  cursorActive,
}: LetterLayerProps) {
  const { camera } = useThree();
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const stripRef = useRef<THREE.InstancedMesh>(null);
  const rippleRef = useRef<THREE.Mesh>(null);

  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [clickAnim, setClickAnim] = useState<{ id: number; time: number } | null>(null);
  const hoverAmt = useRef(0);

  const hasFilter = selectedProviders ? selectedProviders.size > 0 : false;

  // Smooth per-pin opacity and scale
  const opaRef = useRef<Float32Array | null>(null);
  const scaleRef = useRef<Float32Array | null>(null);

  // Cursor rustle state
  const rustleRef = useRef<Float32Array | null>(null);

  // ── Geometries (created once) ──
  const letterGeo = useMemo(() => buildFoldedLetterGeo(), []);
  const stripGeo = useMemo(() => buildStripGeo(), []);

  // ── Atlas ──
  const { texture: atlas, getUV } = useMemo(() => buildTextureAtlas(pins), [pins]);
  useEffect(() => () => { atlas.dispose(); }, [atlas]);

  // ── Materials ──
  const paperMat = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: PAPER_VERT,
      fragmentShader: PAPER_FRAG,
      uniforms: { uAtlas: { value: null }, uOpacity: { value: 1 } },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true,
    }),
    [],
  );

  const stripMat = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: STRIP_VERT,
      fragmentShader: STRIP_FRAG,
      uniforms: { uOpacity: { value: 1 } },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    [],
  );

  useEffect(() => { paperMat.uniforms.uAtlas.value = atlas; }, [atlas, paperMat]);

  // ── Per-pin derived data ──
  const pinData = useMemo(() => {
    return pins.map((pin) => {
      const [x, , z] = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
      const h = hashId(pin.id);
      // Random XZ jitter ±0.01
      const jx = (((h % 1000) / 1000) - 0.5) * 0.02;
      const jz = (((h % 997) / 997) - 0.5) * 0.02;
      return {
        x: x + jx,
        z: z + jz,
        rotY: ((h % 1000) / 1000) * Math.PI * 2,
        scale: 0.85 + ((h % 100) / 100) * 0.3,
        sentiment: pin.sentiment,
        uv: getUV(pin.percentageChange, pin.verified),
      };
    });
  }, [pins, getUV]);

  // ── Entry stagger delays (shuffled) ──
  const entryDelays = useMemo(() => {
    const indices = pins.map((_, i) => i);
    const shuffled = [...indices].sort((a, b) => {
      const ha = ((a * 2654435761) >>> 0) % 1000000;
      const hb = ((b * 2654435761) >>> 0) % 1000000;
      return ha - hb;
    });
    const out = new Float32Array(pins.length);
    shuffled.forEach((origIdx, pos) => {
      out[origIdx] = ENTRY_START + pos * ENTRY_STAGGER;
    });
    return out;
  }, [pins.length]);

  // ── Setup per-instance attributes on mount / pin change ──
  useEffect(() => {
    const mesh = meshRef.current;
    const strip = stripRef.current;
    if (!mesh || !strip || pinData.length === 0) return;

    const n = pinData.length;
    const atlOff = new Float32Array(n * 4);
    const opa = new Float32Array(n).fill(1);
    const stripOpa = new Float32Array(n).fill(1);

    const tmpM = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion();
    const tmpV = new THREE.Vector3();
    const tmpS = new THREE.Vector3();
    const yAx = new THREE.Vector3(0, 1, 0);
    const tmpC = new THREE.Color();

    for (let i = 0; i < n; i++) {
      const d = pinData[i];
      atlOff[i * 4] = d.uv[0];
      atlOff[i * 4 + 1] = d.uv[1];
      atlOff[i * 4 + 2] = d.uv[2];
      atlOff[i * 4 + 3] = d.uv[3];

      // Initial transform — flat on map
      tmpV.set(d.x, MAP_Y, d.z);
      tmpQ.setFromAxisAngle(yAx, d.rotY);
      tmpS.setScalar(d.scale);
      tmpM.compose(tmpV, tmpQ, tmpS);
      mesh.setMatrixAt(i, tmpM);
      strip.setMatrixAt(i, tmpM);

      // Sentiment strip color
      tmpC.set(SENTIMENT_COLORS[pins[i].sentiment]);
      strip.setColorAt(i, tmpC);
    }

    mesh.geometry.setAttribute("aAtlasOffset", new THREE.InstancedBufferAttribute(atlOff, 4));
    mesh.geometry.setAttribute("aOpacity", new THREE.InstancedBufferAttribute(opa, 1));
    mesh.instanceMatrix.needsUpdate = true;

    strip.geometry.setAttribute("aOpacity", new THREE.InstancedBufferAttribute(stripOpa, 1));
    strip.instanceMatrix.needsUpdate = true;
    if (strip.instanceColor) strip.instanceColor.needsUpdate = true;
  }, [pinData, pins]);

  // ── Reusable temporaries ──
  const tmpMatrix = useMemo(() => new THREE.Matrix4(), []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);
  const tmpScl = useMemo(() => new THREE.Vector3(), []);
  const yAxisV = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const camDirV = useMemo(() => new THREE.Vector3(), []);
  const crossVec = useMemo(() => new THREE.Vector3(), []);
  const tiltQuat = useMemo(() => new THREE.Quaternion(), []);
  const rustleQuat = useMemo(() => new THREE.Quaternion(), []);
  const rustleDirV = useMemo(() => new THREE.Vector3(), []);
  const rustleCrossV = useMemo(() => new THREE.Vector3(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  // ── Per-frame animation loop ──
  useFrame(() => {
    const now = performance.now() / 1000;
    const count = pins.length;
    if (count === 0) return;

    // Ensure opacity / scale arrays exist
    if (!opaRef.current || opaRef.current.length !== count) {
      opaRef.current = new Float32Array(count).fill(1);
    }
    if (!scaleRef.current || scaleRef.current.length !== count) {
      scaleRef.current = new Float32Array(count).fill(1);
    }

    const LERP = 0.12;
    const mOpa = meshRef.current?.geometry.getAttribute("aOpacity") as THREE.InstancedBufferAttribute | null;
    const sOpa = stripRef.current?.geometry.getAttribute("aOpacity") as THREE.InstancedBufferAttribute | null;

    // ── Per-pin opacity / scale targets ──
    for (let i = 0; i < count; i++) {
      const pin = pins[i];
      let targetOpa = 1;
      let targetScale = 1;

      // Provider filter dimming
      if (hasFilter && !selectedProviders?.has(pin.provider)) {
        targetOpa = 0.1;
      }

      // Solo / cluster visibility — clustered pins fade to 0
      if (soloIds && !soloIds.has(pin.id)) {
        targetOpa = 0;
      }

      // Story mode overrides
      if (storyActive) {
        let storyOpa = storyPinOpacity ?? 1;

        // Province highlighting (slide 2)
        if (storyHighlightedProvince) {
          const prov = FSA_TO_PROV[pin.postalCode[0]] ?? "";
          if (prov !== storyHighlightedProvince) storyOpa = Math.min(storyOpa, 0.15);
        }

        // Clean-split dimming (slide 4)
        if (storyPinColorMode === "clean-split") {
          const isClean = pin.insuranceType === "Auto"
            ? (pin.atFaultClaims === 0 && (pin.minorConvictions ?? 0) === 0)
            : pin.insuranceType === "Home" ? pin.homeClaims === 0 : false;
          if (!isClean) storyOpa = Math.min(storyOpa, 0.15);
        }

        // Action dimming (slide 5)
        if (storyPinColorMode === "action" && pin.action === "Staying") {
          storyOpa = Math.min(storyOpa, 0.3);
        }

        targetOpa = Math.min(targetOpa, storyOpa);

        // Update strip color for story color modes
        if (stripRef.current && storyPinColorMode) {
          let hex: string;
          if (storyPinColorMode === "provider") hex = getProviderColor(pin.provider);
          else if (storyPinColorMode === "action") hex = ACTION_COLORS[pin.action] ?? "#AAAAAA";
          else if (storyPinColorMode === "clean-split") {
            const isClean = pin.insuranceType === "Auto"
              ? (pin.atFaultClaims === 0 && (pin.minorConvictions ?? 0) === 0)
              : pin.insuranceType === "Home" ? pin.homeClaims === 0 : false;
            hex = isClean ? "#4AADA1" : "#D97A3E";
          } else {
            hex = SENTIMENT_COLORS[pin.sentiment];
          }
          tmpColor.set(hex);
          stripRef.current.setColorAt(i, tmpColor);
        }
      }

      // Lens mode
      if (!storyActive && lensActive && lensInsideIds && lensInsideIds.size > 0) {
        const inside = lensInsideIds.has(pin.id);
        if (inside) {
          if (cleanRecordOnly && lensCleanIds && !lensCleanIds.has(pin.id)) {
            targetOpa = Math.min(targetOpa, 0.15);
          } else {
            targetScale = 1.3;
          }
        } else {
          targetOpa = Math.min(targetOpa, 0.6);
        }
      }

      // Smooth lerp
      opaRef.current[i] += (targetOpa - opaRef.current[i]) * LERP;
      scaleRef.current[i] += (targetScale - scaleRef.current[i]) * LERP;

      if (mOpa) mOpa.setX(i, opaRef.current[i]);
      if (sOpa) sOpa.setX(i, opaRef.current[i]);
    }
    if (mOpa) mOpa.needsUpdate = true;
    if (sOpa) sOpa.needsUpdate = true;
    if (storyActive && stripRef.current?.instanceColor) {
      stripRef.current.instanceColor.needsUpdate = true;
    }

    // ── Update paper + strip matrices ──
    if (meshRef.current && stripRef.current) {
      paperMat.uniforms.uOpacity.value = pinOpacity;
      stripMat.uniforms.uOpacity.value = pinOpacity;

      // Hover interpolation
      const hTarget = hoveredId !== null ? 1 : 0;
      hoverAmt.current += (hTarget - hoverAmt.current) * 0.15;

      // Click bounce
      let bounce = 1;
      let rippleT = -1;
      if (clickAnim) {
        const ce = now - clickAnim.time;
        if (ce < 0.1) bounce = 1 + 0.1 * (ce / 0.1);
        else if (ce < 0.2) bounce = 1.1 - 0.1 * ((ce - 0.1) / 0.1);
        if (ce < 0.3) rippleT = ce / 0.3;
      }

      for (let i = 0; i < count; i++) {
        const d = pinData[i];

        // Entry stagger scale
        let eS = 1;
        if (entryElapsed !== undefined && entryElapsed < 999) {
          const delay = entryDelays[i];
          if (entryElapsed >= delay) {
            eS = easeOutBack(Math.min((entryElapsed - delay) / ENTRY_DURATION, 1));
          } else {
            eS = 0;
          }
        }

        let liftY = 0;
        tmpQuat.setFromAxisAngle(yAxisV, d.rotY);

        // Hover: lift + tilt toward camera
        if (i === hoveredId && hoverAmt.current > 0.01) {
          liftY = HOVER_LIFT * hoverAmt.current;
          camDirV.set(camera.position.x - d.x, 0, camera.position.z - d.z);
          if (camDirV.lengthSq() > 0.001) {
            camDirV.normalize();
            crossVec.crossVectors(yAxisV, camDirV).normalize();
            tiltQuat.setFromAxisAngle(crossVec, -HOVER_TILT * hoverAmt.current);
            tmpQuat.premultiply(tiltQuat);
          }
        }

        // Cursor rustle (desktop only)
        if (cursorMapPos?.current && cursorActive?.current?.active) {
          if (!rustleRef.current || rustleRef.current.length < count * 2) {
            rustleRef.current = new Float32Array(count * 2);
          }
          const cx = cursorMapPos.current.x;
          const cz = cursorMapPos.current.z;
          const dx = d.x - cx, dz = d.z - cz;
          const dist = Math.sqrt(dx * dx + dz * dz);
          const RUSTLE_RADIUS = 0.8;
          const RUSTLE_MAX = 0.06;
          const RUSTLE_DAMP = 0.08;

          if (dist < RUSTLE_RADIUS && dist > 0.001) {
            const falloff = 1 - (dist / RUSTLE_RADIUS) * (dist / RUSTLE_RADIUS);
            const invD = 1 / dist;
            const ttX = (dx * invD) * falloff * RUSTLE_MAX;
            const ttZ = (dz * invD) * falloff * RUSTLE_MAX;
            rustleRef.current[i * 2] += (ttX - rustleRef.current[i * 2]) * RUSTLE_DAMP;
            rustleRef.current[i * 2 + 1] += (ttZ - rustleRef.current[i * 2 + 1]) * RUSTLE_DAMP;
          } else {
            rustleRef.current[i * 2] *= (1 - RUSTLE_DAMP);
            rustleRef.current[i * 2 + 1] *= (1 - RUSTLE_DAMP);
          }

          const rtx = rustleRef.current[i * 2];
          const rtz = rustleRef.current[i * 2 + 1];
          if (Math.abs(rtx) > 0.0005 || Math.abs(rtz) > 0.0005) {
            rustleDirV.set(rtx, 0, rtz);
            const mag = rustleDirV.length();
            rustleDirV.normalize();
            rustleCrossV.crossVectors(yAxisV, rustleDirV).normalize();
            rustleQuat.setFromAxisAngle(rustleCrossV, -mag);
            tmpQuat.premultiply(rustleQuat);
          }
        }

        let s = d.scale * eS * (scaleRef.current?.[i] ?? 1);
        if (clickAnim && i === clickAnim.id) s *= bounce;

        tmpPos.set(d.x, MAP_Y + liftY, d.z);
        tmpScl.setScalar(s);
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScl);
        meshRef.current!.setMatrixAt(i, tmpMatrix);
        stripRef.current!.setMatrixAt(i, tmpMatrix);
      }
      meshRef.current.instanceMatrix.needsUpdate = true;
      stripRef.current.instanceMatrix.needsUpdate = true;

      // Click ripple ring
      if (rippleRef.current) {
        if (rippleT >= 0 && clickAnim) {
          const cd = pinData[clickAnim.id];
          rippleRef.current.visible = true;
          rippleRef.current.position.set(cd.x, MAP_Y + 0.002, cd.z);
          rippleRef.current.scale.setScalar((0.02 + rippleT * 0.1) / 0.02);
          (rippleRef.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - rippleT);
        } else {
          rippleRef.current.visible = false;
        }
      }
    }
  });

  // ── Hover state ──
  const hoveredPin = hoveredId !== null ? pins[hoveredId] : null;
  const hoveredData = hoveredId !== null ? pinData[hoveredId] : null;

  if (pins.length === 0) return null;

  return (
    <>
      {/* Paper letter mesh — flat with single fold */}
      <instancedMesh
        key={`letters-${pins.length}`}
        ref={meshRef}
        args={[letterGeo, paperMat, pins.length]}
        frustumCulled={false}
        onPointerMove={
          isTouchDevice
            ? undefined
            : (e) => {
                if (pinOpacity < 0.3) return;
                e.stopPropagation();
                const id = e.instanceId;
                if (id !== undefined && id !== null) {
                  // Don't interact with clustered (hidden) pins
                  if (soloIds && !soloIds.has(pins[id].id)) return;
                  const dim = hasFilter && selectedProviders && !selectedProviders.has(pins[id].provider);
                  if (!dim) {
                    setHoveredId(id);
                    document.body.style.cursor = "pointer";
                    return;
                  }
                }
                setHoveredId(null);
                document.body.style.cursor = "grab";
              }
        }
        onPointerOut={() => {
          setHoveredId(null);
          document.body.style.cursor = "grab";
        }}
        onClick={(e) => {
          if (pinOpacity < 0.3) return;
          if (lensActive) return;
          e.stopPropagation();
          const id = e.instanceId;
          if (id !== undefined && id !== null) {
            if (soloIds && !soloIds.has(pins[id].id)) return;
            onPinClick?.(pins[id]);
            setClickAnim({ id, time: performance.now() / 1000 });
          }
        }}
      />

      {/* Sentiment strip — colored left-edge tab */}
      <instancedMesh
        key={`strips-${pins.length}`}
        ref={stripRef}
        args={[stripGeo, stripMat, pins.length]}
        frustumCulled={false}
      />

      {/* Hover shadow beneath lifted letter */}
      {hoveredId !== null && hoveredData && (
        <mesh position={[hoveredData.x, MAP_Y + 0.001, hoveredData.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.04, 16]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.08} depthWrite={false} />
        </mesh>
      )}

      {/* Click ripple ring (reusable, positioned per-frame) */}
      <mesh ref={rippleRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[0.02, 0.003, 8, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.5} />
      </mesh>

      {/* Hover tooltip — desktop only */}
      {!isTouchDevice && hoveredId !== null && hoveredPin && hoveredData && pinOpacity > 0.3 && (
        <group position={[hoveredData.x, MAP_Y, hoveredData.z]}>
          <Html
            position={[0, LETTER_H + 0.05, 0]}
            center
            distanceFactor={8}
            zIndexRange={[0, 100]}
            style={{ pointerEvents: "none" }}
          >
            <div
              style={{
                background: "var(--bg-card, #fff)",
                borderRadius: "var(--radius-md, 10px)",
                padding: "8px 12px",
                boxShadow: "var(--shadow-md, 0 2px 12px rgba(0,0,0,0.10))",
                width: "220px",
              }}
            >
              <div
                style={{
                  fontFamily: "var(--font-sans, 'Inter', sans-serif)",
                  fontWeight: 400,
                  fontSize: "13px",
                  color: "var(--text-primary, #2B2B2B)",
                  lineHeight: 1.4,
                  marginBottom: "4px",
                }}
              >
                {truncate(hoveredPin.comment, 60)}
              </div>
              <div
                style={{
                  fontFamily: "var(--font-sans, 'Inter', sans-serif)",
                  fontSize: "11px",
                  color: "var(--text-secondary, rgba(0,0,0,0.4))",
                  display: "flex",
                  alignItems: "center",
                  gap: "3px",
                }}
              >
                <span style={{ color: SENTIMENT_COLORS[hoveredPin.sentiment] }}>
                  &uarr;{hoveredPin.percentageChange}%
                </span>
                <span>&middot;</span>
                {hoveredPin.verified && <ShieldIcon />}
                <span>{hoveredPin.provider}</span>
                <span>&middot;</span>
                <span>{hoveredPin.insuranceType}</span>
              </div>
            </div>
          </Html>
        </group>
      )}
    </>
  );
}
