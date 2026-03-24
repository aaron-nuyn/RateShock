"use client";

import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { Pin, SENTIMENT_COLORS } from "@/data/pins";
import { getProviderColor } from "@/data/providerColors";
import { latLngToPosition } from "@/utils/geoProjection";
import type { ColorMode } from "./FilterPanel";

interface PinMeshProps {
  pin: Pin;
  opacity: number;
  onClick?: (pin: Pin) => void;
  colorMode?: ColorMode;
  dimmed?: boolean;
  isTouchDevice?: boolean;
  // Entry stagger: delay in seconds before this pin scales up from 0→1
  entryDelay?: number;
  entryScaleDuration?: number;
}

function changeToHeight(pct: number): number {
  return 0.1 + (pct / 45) * 1.1;
}

const SPHERE_RADIUS = 0.035;
const CYLINDER_RADIUS = 0.02;
const HALO_RADIUS = 0.05;
const HALO_TUBE = 0.005;
const BASE_EMISSIVE = 0.15;
const HOVER_EMISSIVE = 0.30;

const MOBILE_HIT_RADIUS = 0.12;
const DESKTOP_HIT_RADIUS = 0.06;

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen).trimEnd() + "…";
}

function ShieldIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" style={{ display: "inline-block", verticalAlign: "middle", marginRight: 2 }}>
      <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="#4AADA1" fillOpacity={0.8} />
      <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Overshoot to ~1.15x then settle to 1.0
function easeOutBack(t: number): number {
  const c1 = 2.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export default function PinMesh({
  pin,
  opacity,
  onClick,
  colorMode = "sentiment",
  dimmed = false,
  isTouchDevice = false,
  entryDelay,
  entryScaleDuration = 0.3,
}: PinMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const currentScale = useRef(1);
  const currentEmissive = useRef(BASE_EMISSIVE);
  const currentOpacity = useRef(opacity);

  // Entry stagger state
  const entryScale = useRef(entryDelay !== undefined ? 0 : 1);
  const mountTime = useRef(0);

  const stemMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const headMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const color = useMemo(() => {
    if (colorMode === "provider") {
      return new THREE.Color(getProviderColor(pin.provider));
    }
    return new THREE.Color(SENTIMENT_COLORS[pin.sentiment]);
  }, [pin.sentiment, pin.provider, colorMode]);

  const height = useMemo(() => changeToHeight(pin.percentageChange), [pin.percentageChange]);

  const position = useMemo(() => {
    const [x, y, z] = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
    return new THREE.Vector3(x, y, z);
  }, [pin.coordinates]);

  const baseY = position.y;
  const effectiveOpacity = dimmed ? opacity * 0.1 : opacity;
  const hitRadius = isTouchDevice ? MOBILE_HIT_RADIUS : DESKTOP_HIT_RADIUS;

  useFrame((state) => {
    if (!groupRef.current) return;

    // Track mount time for entry stagger
    if (mountTime.current === 0) mountTime.current = state.clock.elapsedTime;

    // Entry stagger: scale from 0→1 after delay
    if (entryDelay !== undefined && entryScale.current < 1) {
      const elapsed = state.clock.elapsedTime - mountTime.current;
      if (elapsed >= entryDelay) {
        const t = Math.min((elapsed - entryDelay) / entryScaleDuration, 1);
        entryScale.current = easeOutBack(t);
      }
    }

    // Subtle idle float
    const phase = parseInt(pin.id.replace(/\D/g, ""), 10) * 0.7;
    groupRef.current.position.y = baseY + Math.sin(state.clock.elapsedTime * 0.8 + phase) * 0.005;

    // Smooth scale — multiply by entry scale
    const targetScale = hovered && !dimmed ? 1.15 : 1;
    currentScale.current += (targetScale - currentScale.current) * 0.12;
    groupRef.current.scale.setScalar(currentScale.current * entryScale.current);

    // Smooth emissive
    const targetEmissive = hovered && !dimmed ? HOVER_EMISSIVE : BASE_EMISSIVE;
    currentEmissive.current += (targetEmissive - currentEmissive.current) * 0.12;

    // Smooth opacity for dimming transitions
    currentOpacity.current += (effectiveOpacity - currentOpacity.current) * 0.08;

    if (stemMatRef.current) {
      stemMatRef.current.emissiveIntensity = currentEmissive.current;
      stemMatRef.current.opacity = currentOpacity.current;
      stemMatRef.current.color.lerp(color, 0.1);
      stemMatRef.current.emissive.lerp(color, 0.1);
    }
    if (headMatRef.current) {
      headMatRef.current.emissiveIntensity = currentEmissive.current;
      headMatRef.current.opacity = currentOpacity.current;
      headMatRef.current.color.lerp(color, 0.1);
      headMatRef.current.emissive.lerp(color, 0.1);
    }
  });

  if (opacity < 0.01) return null;

  return (
    <group ref={groupRef} position={position}>
      {/* Invisible hit target — larger on touch devices */}
      <mesh
        position={[0, height / 2 + SPHERE_RADIUS, 0]}
        onPointerOver={isTouchDevice ? undefined : (e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={isTouchDevice ? undefined : () => {
          setHovered(false);
          document.body.style.cursor = "default";
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClick?.(pin);
        }}
      >
        <cylinderGeometry args={[hitRadius, hitRadius, height + SPHERE_RADIUS * 2, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>

      {/* Cylinder stem */}
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[CYLINDER_RADIUS, CYLINDER_RADIUS, height, 8]} />
        <meshStandardMaterial
          ref={stemMatRef}
          color={color}
          emissive={color}
          emissiveIntensity={BASE_EMISSIVE}
          transparent
          opacity={effectiveOpacity}
          roughness={0.6}
          metalness={0.1}
        />
      </mesh>

      {/* Sphere head */}
      <mesh position={[0, height + SPHERE_RADIUS, 0]}>
        <sphereGeometry args={[SPHERE_RADIUS, 12, 12]} />
        <meshStandardMaterial
          ref={headMatRef}
          color={color}
          emissive={color}
          emissiveIntensity={BASE_EMISSIVE}
          transparent
          opacity={effectiveOpacity}
          roughness={0.5}
          metalness={0.1}
        />
      </mesh>

      {/* Verified halo */}
      {pin.verified && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
          <torusGeometry args={[HALO_RADIUS, HALO_TUBE, 8, 24]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={0.3}
            transparent
            opacity={effectiveOpacity * 0.7}
            roughness={0.3}
          />
        </mesh>
      )}

      {/* Hover tooltip — desktop only */}
      {!isTouchDevice && hovered && !dimmed && opacity > 0.3 && (
        <Html
          position={[0, height + SPHERE_RADIUS * 2 + 0.08, 0]}
          center
          distanceFactor={8}
          zIndexRange={[0, 100]}
          style={{ pointerEvents: "none" }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: "10px",
              padding: "8px 12px",
              boxShadow: "0 2px 12px rgba(0,0,0,0.10)",
              width: "220px",
            }}
          >
            <div style={{ fontFamily: "'Inter', sans-serif", fontWeight: 400, fontSize: "13px", color: "#1A1A1A", lineHeight: 1.4, marginBottom: "4px" }}>
              {truncate(pin.comment, 60)}
            </div>
            <div style={{ fontFamily: "'Inter', sans-serif", fontSize: "11px", color: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", gap: "3px" }}>
              <span style={{ color: SENTIMENT_COLORS[pin.sentiment] }}>↑{pin.percentageChange}%</span>
              <span>·</span>
              {pin.verified && <ShieldIcon />}
              <span>{pin.provider}</span>
              <span>·</span>
              <span>{pin.insuranceType}</span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}
