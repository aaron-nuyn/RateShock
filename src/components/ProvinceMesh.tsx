"use client";

import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { ProvinceData } from "@/data/canadaProvinces";
import { projectToScene, getProvinceCentroid } from "@/utils/geoProjection";

const EXTRUDE_DEPTH = 0.04;

// Warm off-white gradient: south (warmer) → north (cooler)
const COLOR_SOUTH = new THREE.Color("#EDEAE5");
const COLOR_NORTH = new THREE.Color("#E0DDD6");
const COLOR_HOVER_SOUTH = new THREE.Color("#E8E4DD");
const COLOR_HOVER_NORTH = new THREE.Color("#DBD8D1");
const SIDE_COLOR = new THREE.Color("#D8D5CE");

interface ProvinceMeshProps {
  province: ProvinceData;
  provinceStats?: { postCount: number; medianPct: number } | null;
  showAggregate?: boolean;
  isMobile?: boolean;
  zoomDist?: number;
  storyHighlighted?: boolean;
  storyOverrideColor?: string | null;
  storyOverrideAmount?: number;
  borderFlashTrigger?: number; // increment to trigger a flash
  onHoverChange?: (abbr: string, hovered: boolean) => void;
}

// Custom shader for the top face: latitude-based gradient with hover support
function createMapShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorSouth: { value: COLOR_SOUTH },
      uColorNorth: { value: COLOR_NORTH },
      uHoverColorSouth: { value: COLOR_HOVER_SOUTH },
      uHoverColorNorth: { value: COLOR_HOVER_NORTH },
      uHover: { value: 0.0 },
      uZMin: { value: -5.5 },
      uZMax: { value: 3.5 },
      uOverrideColor: { value: new THREE.Color("#EDEAE5") },
      uOverride: { value: 0.0 },
      uDim: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorSouth;
      uniform vec3 uColorNorth;
      uniform vec3 uHoverColorSouth;
      uniform vec3 uHoverColorNorth;
      uniform float uHover;
      uniform float uZMin;
      uniform float uZMax;
      uniform vec3 uOverrideColor;
      uniform float uOverride;
      uniform float uDim;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        float t = clamp((vWorldPos.z - uZMin) / (uZMax - uZMin), 0.0, 1.0);
        vec3 baseColor = mix(uColorNorth, uColorSouth, t);
        vec3 hoverColor = mix(uHoverColorNorth, uHoverColorSouth, t);
        vec3 color = mix(baseColor, hoverColor, uHover);

        // Story mode: blend toward override color
        color = mix(color, uOverrideColor, uOverride);
        // Dim (for province highlighting — non-highlighted provinces go darker)
        color = mix(color, color * 0.5, uDim);

        vec3 lightDir = normalize(vec3(0.3, 1.0, 0.2));
        float diff = max(dot(vNormal, lightDir), 0.0);
        float ambient = 0.75;
        float lighting = ambient + (1.0 - ambient) * diff;

        gl_FragColor = vec4(color * lighting, 1.0);
      }
    `,
  });
}

function createSideMaterial() {
  return new THREE.MeshStandardMaterial({
    color: SIDE_COLOR,
    roughness: 0.95,
    metalness: 0.0,
  });
}

// Build shapes in 2D (x, y) for ExtrudeGeometry.
// After extrusion, we apply rotateX(-PI/2) which maps:
//   shape x → mesh x,  shape y → mesh -z,  extrusion → mesh y
// So we negate z here so the final mesh z = -(-z) = z, matching
// the projectToScene output that pins/labels also use.
function ringToShape(ring: [number, number][]): THREE.Shape {
  const points = ring.map(([lng, lat]) => {
    const [x, z] = projectToScene(lng, lat);
    return new THREE.Vector2(x, -z); // negate z → after rotateX it becomes +z
  });
  return new THREE.Shape(points);
}

function ringToPath(ring: [number, number][]): THREE.Path {
  const points = ring.map(([lng, lat]) => {
    const [x, z] = projectToScene(lng, lat);
    return new THREE.Vector2(x, -z);
  });
  return new THREE.Path(points);
}

export default function ProvinceMesh({ province, provinceStats, showAggregate, isMobile = false, zoomDist = 15, storyHighlighted = false, storyOverrideColor, storyOverrideAmount = 0, borderFlashTrigger = 0, onHoverChange }: ProvinceMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const hoverVal = useRef(0);

  const { geometry, topMaterial, sideMaterial, edgeGeo } = useMemo(() => {
    const shapes: THREE.Shape[] = [];

    for (const polygon of province.polygons) {
      if (polygon.length === 0 || polygon[0].length < 3) continue;

      const shape = ringToShape(polygon[0]);

      // Subsequent rings are holes (e.g., Great Lakes cutouts in Ontario)
      for (let h = 1; h < polygon.length; h++) {
        if (polygon[h].length < 3) continue;
        shape.holes.push(ringToPath(polygon[h]));
      }

      shapes.push(shape);
    }

    if (shapes.length === 0) {
      return {
        geometry: new THREE.BufferGeometry(),
        topMaterial: createMapShaderMaterial(),
        sideMaterial: createSideMaterial(),
        edgeGeo: new THREE.BufferGeometry(),
      };
    }

    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth: EXTRUDE_DEPTH,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);

    // Separate top faces from side/bottom faces for multi-material
    const normalAttr = geo.getAttribute("normal");
    const indexAttr = geo.getIndex();

    if (indexAttr) {
      const topIndices: number[] = [];
      const sideIndices: number[] = [];

      for (let i = 0; i < indexAttr.count; i += 3) {
        const a = indexAttr.getX(i);
        const ny = normalAttr.getY(a);
        if (ny > 0.5) {
          topIndices.push(indexAttr.getX(i), indexAttr.getX(i + 1), indexAttr.getX(i + 2));
        } else {
          sideIndices.push(indexAttr.getX(i), indexAttr.getX(i + 1), indexAttr.getX(i + 2));
        }
      }

      const newIndices = [...topIndices, ...sideIndices];
      geo.setIndex(newIndices);
      geo.clearGroups();
      geo.addGroup(0, topIndices.length, 0);
      geo.addGroup(topIndices.length, sideIndices.length, 1);
    }

    const topMat = createMapShaderMaterial();
    const sideMat = createSideMaterial();
    const edges = new THREE.EdgesGeometry(geo, 15);

    return { geometry: geo, topMaterial: topMat, sideMaterial: sideMat, edgeGeo: edges };
  }, [province.polygons]);

  // Province label at visual centroid of projected geometry
  const labelPosition = useMemo(() => {
    const [cx, cy, cz] = getProvinceCentroid(province.polygons);

    // Maritime provinces are small and close — offset to prevent overlap
    let ox = 0, oz = 0;
    if (province.abbr === "NS") { ox = 0.15; oz = 0.3; }
    if (province.abbr === "NB") { ox = -0.2; oz = -0.25; }
    if (province.abbr === "PE") { ox = 0.25; oz = -0.3; }

    return new THREE.Vector3(cx + ox, cy, cz + oz);
  }, [province.polygons, province.abbr]);

  // Border flash animation
  const flashMatRef = useRef<THREE.LineBasicMaterial>(null);
  const flashStart = useRef(0);
  const lastFlashTrigger = useRef(0);

  // Lerp refs for story override and dim
  const overrideVal = useRef(0);
  const dimVal = useRef(0);
  const overrideColorRef = useRef(new THREE.Color("#EDEAE5"));

  // Smooth hover + story override transitions
  useFrame(() => {
    const hoverTarget = (hovered || storyHighlighted) ? 1.0 : 0.0;
    hoverVal.current += (hoverTarget - hoverVal.current) * 0.08;
    topMaterial.uniforms.uHover.value = hoverVal.current;

    // Story override color lerp
    const overrideTarget = storyOverrideAmount;
    overrideVal.current += (overrideTarget - overrideVal.current) * 0.04;
    topMaterial.uniforms.uOverride.value = overrideVal.current;

    if (storyOverrideColor) {
      const targetColor = new THREE.Color(storyOverrideColor);
      overrideColorRef.current.lerp(targetColor, 0.04);
      topMaterial.uniforms.uOverrideColor.value.copy(overrideColorRef.current);
    }

    // Story dim lerp (for non-highlighted provinces)
    const dimTarget = (storyOverrideAmount > 0 && !storyHighlighted && storyHighlighted !== undefined) ? 0 : 0;
    dimVal.current += (dimTarget - dimVal.current) * 0.04;
    topMaterial.uniforms.uDim.value = dimVal.current;

    // Border flash animation
    if (borderFlashTrigger > lastFlashTrigger.current) {
      lastFlashTrigger.current = borderFlashTrigger;
      flashStart.current = performance.now() / 1000;
    }
    if (flashMatRef.current && flashStart.current > 0) {
      const elapsed = performance.now() / 1000 - flashStart.current;
      if (elapsed < 0.6) {
        // 0-100ms: ramp up. 100-600ms: fade out
        let opacity: number;
        if (elapsed < 0.1) {
          opacity = (elapsed / 0.1) * 0.35;
        } else {
          const t = (elapsed - 0.1) / 0.5;
          opacity = 0.35 * (1 - t * t); // ease-out
        }
        flashMatRef.current.opacity = opacity;
      } else {
        flashMatRef.current.opacity = 0;
        flashStart.current = 0;
      }
    }
  });

  const isPublic = province.insuranceType === "public";

  return (
    <group>
      <mesh
        ref={meshRef}
        geometry={geometry}
        material={[topMaterial, sideMaterial]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          onHoverChange?.(province.abbr, true);
        }}
        onPointerOut={() => {
          setHovered(false);
          onHoverChange?.(province.abbr, false);
        }}
      />

      {/* Ambient occlusion shadow */}
      <lineSegments geometry={edgeGeo} position={[0, -0.001, 0]}>
        <lineBasicMaterial color="#000000" transparent opacity={0.04} linewidth={1} />
      </lineSegments>

      {/* Embossed boundary: dark groove */}
      <lineSegments geometry={edgeGeo} position={[0, 0.001, 0.001]}>
        <lineBasicMaterial color="#5A5046" transparent opacity={0.08} />
      </lineSegments>

      {/* Embossed boundary: light highlight */}
      <lineSegments geometry={edgeGeo} position={[0, 0.001, -0.001]}>
        <lineBasicMaterial color="#FFFFFF" transparent opacity={0.3} />
      </lineSegments>

      {/* Border flash overlay — accent color, animated opacity */}
      <lineSegments geometry={edgeGeo} position={[0, 0.002, 0]}>
        <lineBasicMaterial ref={flashMatRef} color="#3A6B90" transparent opacity={0} depthWrite={false} />
      </lineSegments>

      {/* Province label — at geographic centroid via Lambert projection */}
      <Html position={labelPosition} center distanceFactor={12} zIndexRange={[0, 100]} style={{ pointerEvents: "none" }}>
        <div className="flex flex-col items-center gap-0.5 select-none">
          <span
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: isMobile ? "8px" : "10px",
              fontWeight: 500,
              textTransform: "uppercase",
              color: "var(--text-tertiary)",
              letterSpacing: "0.08em",
              whiteSpace: "nowrap",
            }}
          >
            {province.abbr}
          </span>
          {/* Sub-label: hidden on mobile unless zoomed in */}
          {(!isMobile || zoomDist < 8) && (
          <span
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "8px",
              fontWeight: 500,
              textTransform: "uppercase",
              color: isPublic ? "rgba(39,122,111,0.3)" : "rgba(0,0,0,0.12)",
              letterSpacing: "0.08em",
              whiteSpace: "nowrap",
            }}
          >
            {isPublic ? "Public" : "Private"}
          </span>
          )}

          {hovered && showAggregate && provinceStats && provinceStats.postCount > 0 && (
            <div
              style={{
                marginTop: "6px",
                background: "#fff",
                borderRadius: "8px",
                padding: "6px 10px",
                boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                whiteSpace: "nowrap",
                fontFamily: "var(--font-sans)",
                fontSize: "11px",
                color: "var(--text-secondary)",
              }}
            >
              <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>{province.name}</span>
              {" · "}{provinceStats.postCount} posts{" · "}median +{provinceStats.medianPct}%
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}
