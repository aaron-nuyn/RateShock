"use client";

import { useMemo } from "react";
import { Pin, SENTIMENT_COLORS } from "@/data/pins";
import { fsaLookup } from "@/data/fsaLookup";

const SENTIMENT_TEXT_COLORS: Record<number, string> = {
  1: "var(--sentiment-1-text)",
  2: "var(--sentiment-2-text)",
  3: "var(--sentiment-3-text)",
  4: "var(--sentiment-4-text)",
  5: "var(--sentiment-5-text)",
};

interface NeighbourhoodDrawerProps {
  fsa: string | null;
  allPins: Pin[];
  visible: boolean;
  onPinClick: (pin: Pin) => void;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

const MOUTH_PATHS: Record<number, string> = {
  1: "M5 9Q7 11 9 9",
  2: "M5 9.5Q7 10.5 9 9.5",
  3: "M5 10H9",
  4: "M5 10.5Q7 9.5 9 10.5",
  5: "M5 11Q7 9 9 11",
};

export default function NeighbourhoodDrawer({ fsa, allPins, visible, onPinClick }: NeighbourhoodDrawerProps) {
  const areaData = useMemo(() => {
    if (!fsa) return null;
    const pins = allPins.filter((p) => p.postalCode === fsa);
    if (pins.length === 0) return null;

    const verifiedCount = pins.filter((p) => p.verified).length;
    const changes = pins.map((p) => p.percentageChange);
    const medianChange = median(changes);

    const providerCounts = new Map<string, number>();
    for (const p of pins) {
      providerCounts.set(p.provider, (providerCounts.get(p.provider) ?? 0) + 1);
    }
    let topProvider = "";
    let topCount = 0;
    for (const [name, count] of providerCounts) {
      if (count > topCount) { topProvider = name; topCount = count; }
    }
    const topProviderPct = Math.round((topCount / pins.length) * 100);

    const entry = fsaLookup[fsa];
    const areaName = entry?.name ?? fsa;

    const recent = [...pins].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 12);

    return {
      areaName,
      fsa,
      count: pins.length,
      verifiedCount,
      medianChange,
      topProvider,
      topProviderPct,
      recent,
    };
  }, [fsa, allPins]);

  if (!visible || !areaData) return null;

  return (
    <div
      role="region"
      aria-label={`Neighbourhood data for ${areaData.areaName}`}
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 11,
        pointerEvents: "auto",
        transform: visible ? "translateY(0)" : "translateY(100%)",
        transition: "transform var(--transition-slow)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: "var(--radius-lg) var(--radius-lg) 0 0",
          boxShadow: "0 -2px 16px rgba(0,0,0,0.06)",
          padding: "16px 24px",
          fontFamily: "var(--font-sans)",
        }}
      >
        {/* Area name + stats row */}
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <span
              style={{
                fontFamily: "var(--font-serif)",
                fontStyle: "italic",
                fontSize: "16px",
                color: "var(--text-primary)",
              }}
            >
              {areaData.areaName} · {areaData.fsa}
            </span>
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-tertiary)", display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <span>{areaData.count} posts</span>
            <span>·</span>
            <span>{areaData.verifiedCount} verified</span>
            <span>·</span>
            <span>Median increase +{areaData.medianChange}%</span>
            <span>·</span>
            <span>Top provider: {areaData.topProvider} ({areaData.topProviderPct}%)</span>
          </div>
        </div>

        {/* Scrollable comment feed strip */}
        <div
          style={{
            display: "flex",
            gap: "10px",
            overflowX: "auto",
            paddingBottom: "4px",
            scrollbarWidth: "none",
          }}
        >
          {areaData.recent.map((pin) => (
            <button
              key={pin.id}
              onClick={() => onPinClick(pin)}
              style={{
                flex: "0 0 200px",
                background: "var(--bg-card-hover)",
                border: "1px solid var(--border-default)",
                borderRadius: "var(--radius-md)",
                padding: "10px 12px",
                cursor: "pointer",
                textAlign: "left",
                display: "flex",
                gap: "8px",
                alignItems: "flex-start",
              }}
            >
              {/* Mini sentiment face */}
              <svg width="20" height="20" viewBox="0 0 14 14" style={{ flexShrink: 0, marginTop: "1px" }}>
                <circle
                  cx="7"
                  cy="7"
                  r="6"
                  fill={SENTIMENT_COLORS[pin.sentiment]}
                  fillOpacity={0.15}
                  stroke={SENTIMENT_COLORS[pin.sentiment]}
                  strokeWidth="1"
                />
                <circle cx="5.5" cy="6" r="0.7" fill={SENTIMENT_COLORS[pin.sentiment]} />
                <circle cx="8.5" cy="6" r="0.7" fill={SENTIMENT_COLORS[pin.sentiment]} />
                <path d={MOUTH_PATHS[pin.sentiment]} fill="none" stroke={SENTIMENT_COLORS[pin.sentiment]} strokeWidth="0.8" strokeLinecap="round" />
              </svg>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--text-primary)",
                    lineHeight: 1.4,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {pin.comment}
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-tertiary)", marginTop: "2px" }}>
                  <span style={{ color: SENTIMENT_TEXT_COLORS[pin.sentiment] }}>+{pin.percentageChange}%</span>
                  {" · "}{pin.provider}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
