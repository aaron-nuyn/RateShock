"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { Pin } from "@/data/pins";
import { latLngToPosition } from "@/utils/geoProjection";

interface ProviderConstellationsProps {
  pins: Pin[];
  opacity: number;
}

interface PinPos {
  idx: number;
  provider: string;
  x: number;
  z: number;
  y: number;
}

// ~50km in scene units (rough approximation given our projection scale)
const MAX_DISTANCE = 1.2;
const MAX_CONNECTIONS_PER_PIN = 3;

function computeConstellationLines(pins: Pin[]): [THREE.Vector3, THREE.Vector3][] {
  // Project all pin positions
  const positions: PinPos[] = pins.map((pin, idx) => {
    const [x, y, z] = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
    return { idx, provider: pin.provider, x, z, y };
  });

  // Group by provider
  const byProvider = new Map<string, PinPos[]>();
  for (const p of positions) {
    if (!byProvider.has(p.provider)) byProvider.set(p.provider, []);
    byProvider.get(p.provider)!.push(p);
  }

  const connections: Set<string> = new Set();
  const lines: [THREE.Vector3, THREE.Vector3][] = [];
  const connectionCount = new Map<number, number>();

  for (const [, group] of byProvider) {
    if (group.length < 2) continue;

    for (const pin of group) {
      const currentCount = connectionCount.get(pin.idx) || 0;
      if (currentCount >= MAX_CONNECTIONS_PER_PIN) continue;

      // Find nearest neighbors in same provider group
      const neighbors = group
        .filter((other) => other.idx !== pin.idx)
        .map((other) => {
          const dx = pin.x - other.x;
          const dz = pin.z - other.z;
          return { other, dist: Math.sqrt(dx * dx + dz * dz) };
        })
        .filter((n) => n.dist < MAX_DISTANCE)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, MAX_CONNECTIONS_PER_PIN);

      for (const { other } of neighbors) {
        const key = [Math.min(pin.idx, other.idx), Math.max(pin.idx, other.idx)].join("-");
        if (connections.has(key)) continue;

        const otherCount = connectionCount.get(other.idx) || 0;
        if (otherCount >= MAX_CONNECTIONS_PER_PIN) continue;

        connections.add(key);
        connectionCount.set(pin.idx, (connectionCount.get(pin.idx) || 0) + 1);
        connectionCount.set(other.idx, (connectionCount.get(other.idx) || 0) + 1);

        // Lines sit just above the map surface
        const lineY = 0.06;
        lines.push([
          new THREE.Vector3(pin.x, lineY, pin.z),
          new THREE.Vector3(other.x, lineY, other.z),
        ]);
      }
    }
  }

  return lines;
}

export default function ProviderConstellations({ pins, opacity }: ProviderConstellationsProps) {
  const geometry = useMemo(() => {
    const lines = computeConstellationLines(pins);
    const points: THREE.Vector3[] = [];
    for (const [a, b] of lines) {
      points.push(a, b);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    return geo;
  }, [pins]);

  if (opacity < 0.01) return null;

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial
        color="#000000"
        transparent
        opacity={0.04 * opacity}
        depthWrite={false}
      />
    </lineSegments>
  );
}
