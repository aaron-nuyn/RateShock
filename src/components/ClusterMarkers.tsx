"use client";

import { useState } from "react";
import { Html } from "@react-three/drei";
import type { Cluster } from "@/hooks/usePinClusters";
import { SENTIMENT_COLORS } from "@/data/pins";
import type { StoryPinColorMode } from "./LetterLayer";
import { getProviderColor } from "@/data/providerColors";
import { fsaLookup } from "@/data/fsaLookup";

// ─── Action colors (shared with LetterLayer) ─────────────────────────

const ACTION_COLORS: Record<string, string> = {
  "Staying": "#AAAAAA",
  "Considering switching": "#D4A843",
  "Actively shopping": "#D97A3E",
  "Already switched": "#4AADA1",
};

// ─── Provider abbreviations for story slide 3 ────────────────────────

const PROVIDER_ABBR: Record<string, string> = {
  "Intact": "INT", "Aviva": "AVA", "TD Insurance": "TD",
  "Desjardins": "DES", "The Co-operators": "CO-OP", "Wawanesa": "WAW",
  "Economical / Definity": "ECO", "RSA": "RSA", "Allstate": "ALL",
  "CAA": "CAA", "CAA Insurance": "CAA", "Belairdirect": "BEL",
  "ICBC": "ICBC", "SGI": "SGI", "MPI": "MPI", "Sonnet": "SON",
  "Beneva": "BEN", "La Capitale": "LAC", "Promutuel": "PRO",
  "SSQ Insurance": "SSQ", "AMA Insurance": "AMA",
};

// ─── Helpers ──────────────────────────────────────────────────────────

/** Resolve a short city name from the cluster's most common FSA */
function getCityName(cluster: Cluster): string | null {
  // Find the most common FSA in this cluster
  const fsaCounts = new Map<string, number>();
  for (const p of cluster.pins) {
    fsaCounts.set(p.postalCode, (fsaCounts.get(p.postalCode) ?? 0) + 1);
  }
  let topFsa = "";
  let topCount = 0;
  for (const [fsa, count] of fsaCounts) {
    if (count > topCount) { topFsa = fsa; topCount = count; }
  }
  const entry = fsaLookup[topFsa];
  if (!entry) return null;
  // Strip province/region qualifiers for brevity — take the city part before comma
  const name = entry.name.split(",")[0].trim();
  return name || null;
}

function getClusterSize(count: number): { d: number; fs: number } {
  if (count <= 5) return { d: 28, fs: 12 };
  if (count <= 15) return { d: 36, fs: 14 };
  if (count <= 30) return { d: 44, fs: 16 };
  return { d: 52, fs: 18 };
}

function getColor(c: Cluster, colorMode?: StoryPinColorMode): string {
  if (colorMode === "provider") return getProviderColor(c.dominantProvider);
  if (colorMode === "action") return ACTION_COLORS[c.dominantAction] ?? "#AAAAAA";
  if (colorMode === "clean-split") return c.cleanCount >= c.claimsCount ? "#4AADA1" : "#D97A3E";
  return SENTIMENT_COLORS[c.dominantSentiment];
}

// ─── Props ────────────────────────────────────────────────────────────

interface ClusterMarkersProps {
  clusters: Cluster[];
  onClusterClick: (c: Cluster) => void;
  opacity: number;
  isTouchDevice: boolean;
  isMobile: boolean;
  storyPinColorMode?: StoryPinColorMode;
}

// ─── Component ────────────────────────────────────────────────────────

export default function ClusterMarkers({
  clusters, onClusterClick, opacity, isTouchDevice, isMobile, storyPinColorMode,
}: ClusterMarkersProps) {
  if (opacity < 0.01 || clusters.length === 0) return null;

  return (
    <>
      {clusters.map(c => (
        <ClusterBadge
          key={c.id}
          cluster={c}
          onClick={onClusterClick}
          isTouchDevice={isTouchDevice}
          colorMode={storyPinColorMode}
          opacity={opacity}
        />
      ))}
    </>
  );
}

// ─── Single cluster badge ─────────────────────────────────────────────

function ClusterBadge({ cluster, onClick, isTouchDevice, colorMode, opacity }: {
  cluster: Cluster;
  onClick: (c: Cluster) => void;
  isTouchDevice: boolean;
  colorMode?: StoryPinColorMode;
  opacity: number;
}) {
  const [hovered, setHovered] = useState(false);
  const { d, fs } = getClusterSize(cluster.count);
  const color = getColor(cluster, colorMode);
  const [cx, cy, cz] = cluster.centroidWorld;
  const cityName = getCityName(cluster);

  // Sub-label: context-dependent
  const sublabel = colorMode === "provider"
    ? (PROVIDER_ABBR[cluster.dominantProvider] ?? cluster.dominantProvider.slice(0, 3).toUpperCase())
    : colorMode === "clean-split"
      ? `${cluster.cleanCount >= cluster.claimsCount ? cluster.cleanCount : cluster.claimsCount}`
      : `+${cluster.medianIncrease}%`;

  return (
    <group position={[cx, cy + 0.05, cz]}>
      <Html
        center
        zIndexRange={[0, 50]}
        style={{
          pointerEvents: "auto",
          opacity,
          transition: "opacity 200ms ease-out",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            cursor: "pointer",
            transform: hovered ? "scale(1.1)" : "scale(1)",
            transition: "transform 150ms ease-out",
            position: "relative",
          }}
          onClick={(e) => { e.stopPropagation(); onClick(cluster); }}
          onMouseEnter={() => !isTouchDevice && setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          {/* Circle badge */}
          <div style={{
            position: "relative",
            width: d,
            height: d,
            borderRadius: "50%",
            backgroundColor: color,
            opacity: 0.9,
            border: "2px solid rgba(255,255,255,0.6)",
            boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}>
            <span style={{
              fontFamily: "var(--font-sans, 'Inter', sans-serif)",
              fontWeight: 600,
              fontSize: fs,
              color: "#fff",
              lineHeight: 1,
            }}>
              {cluster.count}
            </span>

            {/* Verified badge indicator */}
            {cluster.verifiedCount > 0 && (
              <div style={{
                position: "absolute",
                bottom: -2,
                right: -2,
                width: 12,
                height: 12,
                borderRadius: "50%",
                backgroundColor: "var(--accent-verified-fill, #4AADA1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}>
                <svg width="8" height="8" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z"
                    fill="white"
                    fillOpacity={0.9}
                  />
                </svg>
              </div>
            )}
          </div>

          {/* Median label below the circle */}
          <span style={{
            fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
            fontSize: 10,
            color,
            marginTop: 4,
            whiteSpace: "nowrap",
          }}>
            {sublabel}
          </span>

          {/* City name label — fades in for larger clusters */}
          {cityName && cluster.count >= 3 && (
            <span style={{
              fontFamily: "var(--font-serif, 'EB Garamond', serif)",
              fontSize: 10,
              color: "var(--text-tertiary, rgba(0,0,0,0.35))",
              marginTop: 1,
              whiteSpace: "nowrap",
              maxWidth: 80,
              overflow: "hidden",
              textOverflow: "ellipsis",
              textAlign: "center",
            }}>
              {cityName}
            </span>
          )}

          {/* Hover tooltip — desktop only */}
          {hovered && !isTouchDevice && (
            <div style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              marginTop: 8,
              background: "rgba(255,255,255,0.88)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              borderRadius: "var(--radius-md, 10px)",
              boxShadow: "var(--shadow-md, 0 2px 12px rgba(0,0,0,0.10))",
              padding: "8px 12px",
              minWidth: 160,
              pointerEvents: "none",
              zIndex: 200,
            }}>
              <div style={{
                fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                fontSize: 12,
                color: "var(--text-primary, #2B2B2B)",
                lineHeight: 1.5,
              }}>
                <div style={{ fontWeight: 600 }}>{cluster.count} posts in this area</div>
                <div>Median +{cluster.medianIncrease}% &middot; {cluster.verifiedCount} verified</div>
                <div>Top provider: {cluster.dominantProvider}</div>
              </div>
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}
