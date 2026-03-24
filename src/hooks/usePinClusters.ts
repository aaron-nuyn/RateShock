"use client";

import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Pin } from "@/data/pins";
import { latLngToPosition } from "@/utils/geoProjection";

// ─── Types ────────────────────────────────────────────────────────────

export interface Cluster {
  id: string;
  pins: Pin[];
  centroidWorld: [number, number, number];
  count: number;
  medianIncrease: number;
  dominantSentiment: number;
  verifiedCount: number;
  dominantProvider: string;
  dominantAction: string;
  cleanCount: number;
  claimsCount: number;
}

export interface ClusterResult {
  clusters: Cluster[];
  soloIds: Set<string>;
}

// ─── Helpers ──────────────────────────────────────────────────────────

function median(arr: number[]): number {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

function mode<T>(arr: T[]): T {
  const counts = new Map<T, number>();
  for (const v of arr) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = arr[0], max = 0;
  for (const [k, c] of counts) if (c > max) { best = k; max = c; }
  return best;
}

function isCleanRecord(p: Pin): boolean {
  return p.insuranceType === "Auto"
    ? (p.atFaultClaims === 0 && (p.minorConvictions ?? 0) === 0)
    : p.insuranceType === "Home" ? p.homeClaims === 0 : false;
}

// ─── Constants ────────────────────────────────────────────────────────

const MAP_Y = 0.003;
const THROTTLE_MS = 200;
const _v4 = new THREE.Vector4();

// ─── Component ────────────────────────────────────────────────────────

interface PinClusterComputerProps {
  pins: Pin[];
  threshold?: number;
  disabled?: boolean;
  lensInsideIds?: Set<string>;
  onChange: (result: ClusterResult) => void;
}

export default function PinClusterComputer({
  pins,
  threshold = 48,
  disabled = false,
  lensInsideIds,
  onChange,
}: PinClusterComputerProps) {
  const { camera, size } = useThree();
  const lastCalc = useRef(0);
  const cbRef = useRef(onChange);
  cbRef.current = onChange;

  // Cache world positions (recalculate when pin count changes)
  const wpRef = useRef<[number, number, number][]>([]);
  const pinsLenRef = useRef(0);
  if (pinsLenRef.current !== pins.length) {
    pinsLenRef.current = pins.length;
    wpRef.current = pins.map(p => {
      const [x, , z] = latLngToPosition(p.coordinates[0], p.coordinates[1]);
      return [x, MAP_Y, z];
    });
  }

  // Skip callback when result hasn't changed
  const prevSoloSize = useRef(-1);
  const prevClusterLen = useRef(-1);

  useFrame(() => {
    const now = performance.now();
    if (now - lastCalc.current < THROTTLE_MS) return;
    lastCalc.current = now;

    // Disabled → everything is solo
    if (disabled || pins.length === 0) {
      const allSolo = new Set(pins.map(p => p.id));
      if (allSolo.size !== prevSoloSize.current || 0 !== prevClusterLen.current) {
        prevSoloSize.current = allSolo.size;
        prevClusterLen.current = 0;
        cbRef.current({ clusters: [], soloIds: allSolo });
      }
      return;
    }

    const wp = wpRef.current;
    const threshSq = threshold * threshold;

    // Project all pins to screen space via MVP
    const mvp = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    const sp: [number, number][] = new Array(pins.length);
    for (let i = 0; i < pins.length; i++) {
      const [wx, wy, wz] = wp[i];
      _v4.set(wx, wy, wz, 1).applyMatrix4(mvp);
      if (_v4.w > 0) {
        const inv = 1 / _v4.w;
        sp[i] = [
          (_v4.x * inv * 0.5 + 0.5) * size.width,
          (1 - (_v4.y * inv * 0.5 + 0.5)) * size.height,
        ];
      } else {
        sp[i] = [-99999, -99999]; // behind camera
      }
    }

    // Greedy O(n²) clustering
    const assigned = new Uint8Array(pins.length);
    const groups: number[][] = [];

    // Force lens-inside pins to always be solo
    if (lensInsideIds && lensInsideIds.size > 0) {
      for (let i = 0; i < pins.length; i++) {
        if (lensInsideIds.has(pins[i].id)) assigned[i] = 1;
      }
    }

    for (let i = 0; i < pins.length; i++) {
      if (assigned[i]) continue;
      assigned[i] = 1;
      const group = [i];
      let cx = sp[i][0], cy = sp[i][1];

      for (let j = i + 1; j < pins.length; j++) {
        if (assigned[j]) continue;
        const dx = sp[j][0] - cx, dy = sp[j][1] - cy;
        if (dx * dx + dy * dy < threshSq) {
          assigned[j] = 1;
          group.push(j);
          // Running centroid update
          const n = group.length;
          cx = (cx * (n - 1) + sp[j][0]) / n;
          cy = (cy * (n - 1) + sp[j][1]) / n;
        }
      }
      groups.push(group);
    }

    // Split into clusters (3+ members) and solo pins
    const clusters: Cluster[] = [];
    const soloIds = new Set<string>();

    // Lens-inside pins are always solo
    if (lensInsideIds) {
      for (const id of lensInsideIds) soloIds.add(id);
    }

    for (const group of groups) {
      if (group.length < 3) {
        for (const idx of group) soloIds.add(pins[idx].id);
        continue;
      }

      const mp = group.map(i => pins[i]);
      let ax = 0, ay = 0, az = 0;
      for (const idx of group) { ax += wp[idx][0]; ay += wp[idx][1]; az += wp[idx][2]; }
      const n = group.length;

      clusters.push({
        id: [...group].sort((a, b) => a - b).join(","),
        pins: mp,
        centroidWorld: [ax / n, ay / n, az / n],
        count: n,
        medianIncrease: median(mp.map(p => p.percentageChange)),
        dominantSentiment: mode(mp.map(p => p.sentiment)),
        verifiedCount: mp.filter(p => p.verified).length,
        dominantProvider: mode(mp.map(p => p.provider)),
        dominantAction: mode(mp.map(p => p.action)),
        cleanCount: mp.filter(isCleanRecord).length,
        claimsCount: mp.filter(p => !isCleanRecord(p)).length,
      });
    }

    // Only fire callback if the shape changed
    if (soloIds.size !== prevSoloSize.current || clusters.length !== prevClusterLen.current) {
      prevSoloSize.current = soloIds.size;
      prevClusterLen.current = clusters.length;
      cbRef.current({ clusters, soloIds });
    }
  });

  return null;
}
