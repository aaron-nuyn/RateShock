"use client";

import { useRef, useCallback, useEffect } from "react";
import * as THREE from "three";
import { useThree, useFrame } from "@react-three/fiber";
import { Pin } from "@/data/pins";
import { latLngToPosition } from "@/utils/geoProjection";

const MAP_Y = 0.06;

interface LensRaycasterProps {
  pins: Pin[];
  lensActive: boolean;
  lensScreenX: number;
  lensScreenY: number;
  lensRadiusPx: number;
  throttleMs: number;
  onInsidePinsChange: (insideIds: Set<string>) => void;
}

/**
 * R3F scene component that performs raycasting from the lens screen
 * position to the map plane and determines which pins are inside.
 * Runs inside the Canvas so it has access to useThree().
 */
export default function LensRaycaster({
  pins,
  lensActive,
  lensScreenX,
  lensScreenY,
  lensRadiusPx,
  throttleMs,
  onInsidePinsChange,
}: LensRaycasterProps) {
  const { camera, size } = useThree();

  const raycaster = useRef(new THREE.Raycaster());
  const mapPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), -MAP_Y));
  const ndcVec = useRef(new THREE.Vector2());
  const hitVec = useRef(new THREE.Vector3());
  const edgeHitVec = useRef(new THREE.Vector3());

  const lastCalcTime = useRef(0);
  const prevIdSet = useRef("");

  // Pre-compute pin positions
  const pinPositions = useRef<{ x: number; z: number }[]>([]);
  const lastPinsRef = useRef<Pin[]>([]);

  if (pins !== lastPinsRef.current) {
    lastPinsRef.current = pins;
    pinPositions.current = pins.map((pin) => {
      const [x, , z] = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
      return { x, z };
    });
  }

  useFrame(() => {
    if (!lensActive) return;

    const now = performance.now();
    if (now - lastCalcTime.current < throttleMs) return;
    lastCalcTime.current = now;

    const { width, height } = size;

    // Center NDC
    ndcVec.current.set(
      (lensScreenX / width) * 2 - 1,
      -(lensScreenY / height) * 2 + 1,
    );
    raycaster.current.setFromCamera(ndcVec.current, camera);
    const hit = raycaster.current.ray.intersectPlane(mapPlane.current, hitVec.current);
    if (!hit) { onInsidePinsChange(new Set()); return; }

    // Edge NDC for world radius
    ndcVec.current.set(
      ((lensScreenX + lensRadiusPx) / width) * 2 - 1,
      -(lensScreenY / height) * 2 + 1,
    );
    raycaster.current.setFromCamera(ndcVec.current, camera);
    const edgeHit = raycaster.current.ray.intersectPlane(mapPlane.current, edgeHitVec.current);
    if (!edgeHit) { onInsidePinsChange(new Set()); return; }

    const rSq = (edgeHit.x - hit.x) ** 2 + (edgeHit.z - hit.z) ** 2;
    const positions = pinPositions.current;

    const inside = new Set<string>();
    for (let i = 0; i < positions.length; i++) {
      const dx = positions[i].x - hit.x;
      const dz = positions[i].z - hit.z;
      if (dx * dx + dz * dz <= rSq) {
        inside.add(pins[i].id);
      }
    }

    // Only notify if set changed
    const idStr = [...inside].sort().join(",");
    if (idStr !== prevIdSet.current) {
      prevIdSet.current = idStr;
      onInsidePinsChange(inside);
    }
  });

  return null;
}
