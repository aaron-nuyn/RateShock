"use client";

import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { latLngToPosition } from "@/utils/geoProjection";
import { SENTIMENT_COLORS } from "@/data/pins";
import type { Pin } from "@/data/pins";

interface PinDropAnimationProps {
  pin: Pin;
  onComplete: () => void;
}

// Total animation duration (seconds)
const DURATION = 0.8;
const FALL_END = 0.4; // pin finishes falling
const BOUNCE_END = 0.6; // bounce settles
const RIPPLE_END = 0.8; // ripple fades

// Easing: cubic ease-out for fall, elastic for bounce
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export default function PinDropAnimation({ pin, onComplete }: PinDropAnimationProps) {
  const groupRef = useRef<THREE.Group>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const startTime = useRef<number | null>(null);
  const done = useRef(false);

  const [x, baseY, z] = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
  const color = new THREE.Color(SENTIMENT_COLORS[pin.sentiment]);

  // Pin height from percentage
  const height = 0.1 + (pin.percentageChange / 45) * 1.1;
  const DROP_HEIGHT = 1.5; // how far above it starts

  useFrame(() => {
    if (done.current) return;
    if (startTime.current === null) startTime.current = performance.now() / 1000;

    const elapsed = performance.now() / 1000 - startTime.current;
    const t = Math.min(elapsed / DURATION, 1);

    if (groupRef.current) {
      if (t < FALL_END / DURATION) {
        // Falling phase: drop from above
        const fallT = t / (FALL_END / DURATION);
        const ease = easeOutCubic(fallT);
        groupRef.current.position.y = baseY + DROP_HEIGHT * (1 - ease);
        groupRef.current.scale.setScalar(1);
      } else if (t < BOUNCE_END / DURATION) {
        // Bounce phase: slight overshoot + settle
        const bounceT = (t - FALL_END / DURATION) / ((BOUNCE_END - FALL_END) / DURATION);
        // Damped oscillation
        const bounce = Math.sin(bounceT * Math.PI) * 0.08 * (1 - bounceT);
        groupRef.current.position.y = baseY + bounce;
        // Slight squash at landing
        const squash = 1 + Math.sin(bounceT * Math.PI) * 0.05 * (1 - bounceT);
        groupRef.current.scale.set(1, squash, 1);
      } else {
        groupRef.current.position.y = baseY;
        groupRef.current.scale.setScalar(1);
      }
    }

    // Ripple ring
    if (rippleRef.current) {
      if (t >= FALL_END / DURATION) {
        rippleRef.current.visible = true;
        const rippleT = (t - FALL_END / DURATION) / ((RIPPLE_END - FALL_END) / DURATION);
        const scale = 0.05 + rippleT * 0.25;
        rippleRef.current.scale.setScalar(scale / 0.05);
        const mat = rippleRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.5 * (1 - rippleT);
      } else {
        rippleRef.current.visible = false;
      }
    }

    if (t >= 1 && !done.current) {
      done.current = true;
      onComplete();
    }
  });

  return (
    <>
      <group ref={groupRef} position={[x, baseY + DROP_HEIGHT, z]}>
        {/* Cylinder stem */}
        <mesh position={[0, height / 2, 0]}>
          <cylinderGeometry args={[0.02, 0.02, height, 8]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.25}
            roughness={0.6}
            metalness={0.1}
          />
        </mesh>
        {/* Sphere head */}
        <mesh position={[0, height + 0.035, 0]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.25}
            roughness={0.5}
            metalness={0.1}
          />
        </mesh>
        {/* Verified halo */}
        {pin.verified && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
            <torusGeometry args={[0.05, 0.005, 8, 24]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#ffffff"
              emissiveIntensity={0.3}
              transparent
              opacity={0.7}
              roughness={0.3}
            />
          </mesh>
        )}
      </group>

      {/* Ripple ring at base */}
      <mesh
        ref={rippleRef}
        position={[x, baseY + 0.01, z]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <torusGeometry args={[0.05, 0.003, 8, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} />
      </mesh>
    </>
  );
}
