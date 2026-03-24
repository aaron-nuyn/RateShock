"use client";

import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { latLngToPosition } from "@/utils/geoProjection";
import type { Pin } from "@/data/pins";

// ─── Constants ───────────────────────────────────────────────────────

const LETTER_W = 0.08;
const LETTER_H = 0.1;
const DROP_HEIGHT = 0.5;
const MAP_Y = 0.06;

// Timeline (seconds)
const FALL_DURATION = 0.4;
const UNFOLD_DURATION = 0.4;
const TOTAL_DURATION = 1.0;
const RIPPLE_START = 0.4;
const RIPPLE_DURATION = 0.6;

// Paper base colours per sentiment
const PAPER_COLORS: Record<number, string> = {
  1: "#F5F2EC",
  2: "#F5F0E8",
  3: "#F2ECDF",
  4: "#F0E6D4",
  5: "#EDE0D0",
};

// ─── Helpers ─────────────────────────────────────────────────────────

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = ((h << 5) - h + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

// ─── Component ───────────────────────────────────────────────────────

interface LetterDropAnimationProps {
  pin: Pin;
  onComplete: () => void;
}

export default function LetterDropAnimation({ pin, onComplete }: LetterDropAnimationProps) {
  const groupRef = useRef<THREE.Group>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const startTime = useRef<number | null>(null);
  const done = useRef(false);

  const [x, , z] = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
  const baseY = MAP_Y + Math.max(0, ((pin.percentageChange - 5) / 35) * 0.06);
  const color = PAPER_COLORS[pin.sentiment] ?? "#F5F2EC";
  const rotY = ((hashId(pin.id) % 1000) / 1000) * Math.PI * 2;

  useFrame(() => {
    if (done.current) return;
    if (startTime.current === null) startTime.current = performance.now() / 1000;

    const elapsed = performance.now() / 1000 - startTime.current;
    const group = groupRef.current;
    const ripple = rippleRef.current;

    if (group) {
      if (elapsed < FALL_DURATION) {
        // Fall: accelerating downward (gravity-like quadratic)
        const ft = elapsed / FALL_DURATION;
        const eased = ft * ft;
        group.position.set(x, baseY + DROP_HEIGHT * (1 - eased), z);

        // Paper wobble: ±3° on X during fall, dampening
        const wobble = Math.sin(ft * Math.PI * 4) * 0.052 * (1 - ft);
        group.rotation.set(-Math.PI / 2 + wobble, rotY, 0);
        group.scale.setScalar(1);
      } else if (elapsed < FALL_DURATION + UNFOLD_DURATION) {
        // Unfold: rotate from flat (-90°) to standing (0°)
        const ut = (elapsed - FALL_DURATION) / UNFOLD_DURATION;
        const eased = easeOutCubic(ut);
        group.rotation.set(-Math.PI / 2 * (1 - eased), rotY, 0);

        // Soft landing bounce
        const bounce = Math.sin(ut * Math.PI) * 0.03 * (1 - ut);
        group.position.set(x, baseY + bounce, z);
      } else {
        // Settled
        group.rotation.set(0, rotY, 0);
        group.position.set(x, baseY, z);
      }
    }

    // Ripple ring expands and fades after landing
    if (ripple) {
      if (elapsed >= RIPPLE_START && elapsed < RIPPLE_START + RIPPLE_DURATION) {
        ripple.visible = true;
        const rt = (elapsed - RIPPLE_START) / RIPPLE_DURATION;
        ripple.scale.setScalar((0.05 + rt * 0.35) / 0.05);
        (ripple.material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - rt);
      } else if (elapsed >= RIPPLE_START + RIPPLE_DURATION) {
        ripple.visible = false;
      }
    }

    if (elapsed >= TOTAL_DURATION && !done.current) {
      done.current = true;
      onComplete();
    }
  });

  return (
    <>
      {/* Letter plane — starts flat (envelope), unfolds to standing */}
      <group ref={groupRef} position={[x, baseY + DROP_HEIGHT, z]} rotation={[-Math.PI / 2, rotY, 0]}>
        <mesh position={[0, LETTER_H / 2, 0]}>
          <planeGeometry args={[LETTER_W, LETTER_H]} />
          <meshStandardMaterial
            color={color}
            side={THREE.DoubleSide}
            roughness={0.85}
            metalness={0}
          />
        </mesh>
      </group>

      {/* Ripple ring at landing point */}
      <mesh
        ref={rippleRef}
        position={[x, baseY + 0.005, z]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <torusGeometry args={[0.05, 0.004, 8, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.4} />
      </mesh>
    </>
  );
}
