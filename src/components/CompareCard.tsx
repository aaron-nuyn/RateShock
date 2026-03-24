"use client";

import { useMemo, useEffect, useState } from "react";
import { Pin, samplePins } from "@/data/pins";

interface CompareCardProps {
  pin: Pin | null;
  allPins: Pin[];
  visible: boolean;
  onDismiss: () => void;
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function fsaToProvince(fsa: string): string {
  const map: Record<string, string> = {
    A: "NL", B: "NS", C: "PE", E: "NB", G: "QC", H: "QC", J: "QC",
    K: "ON", L: "ON", M: "ON", N: "ON", P: "ON",
    R: "MB", S: "SK", T: "AB",
    V: "BC", X: "NT", Y: "YT",
  };
  return map[fsa[0]] ?? "ON";
}

// Text-safe sentiment gradient
function pctColor(pct: number): string {
  const stops = [
    { p: 0, r: 39, g: 122, b: 111 },
    { p: 12, r: 90, g: 138, b: 60 },
    { p: 25, r: 158, g: 123, b: 31 },
    { p: 37, r: 180, g: 90, b: 30 },
    { p: 50, r: 192, g: 48, b: 48 },
  ];
  const c = Math.min(50, Math.max(0, pct));
  let i = 0;
  for (; i < stops.length - 1; i++) if (c <= stops[i + 1].p) break;
  const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)];
  const t = a.p === b.p ? 0 : (c - a.p) / (b.p - a.p);
  return `rgb(${Math.round(a.r + (b.r - a.r) * t)},${Math.round(a.g + (b.g - a.g) * t)},${Math.round(a.b + (b.b - a.b) * t)})`;
}

function BarIndicator({
  label,
  medianPct,
  userPct,
  maxPct,
}: {
  label: string;
  medianPct: number;
  userPct: number;
  maxPct: number;
}) {
  const barWidth = `${Math.max(4, (medianPct / maxPct) * 100)}%`;
  const userPos = `${Math.max(4, (userPct / maxPct) * 100)}%`;

  return (
    <div style={{ marginBottom: "14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
        <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{label}</span>
        <span style={{ fontSize: "11px", color: "var(--text-tertiary)" }}>median +{medianPct}%</span>
      </div>
      <div style={{ position: "relative", height: "8px", background: "var(--bg-muted)", borderRadius: "4px" }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            height: "100%",
            width: barWidth,
            background: pctColor(medianPct),
            borderRadius: "4px",
            opacity: 0.3,
            transition: "width 600ms ease",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: userPos,
            top: "-3px",
            width: "3px",
            height: "14px",
            background: pctColor(userPct),
            borderRadius: "2px",
            transform: "translateX(-50%)",
            boxShadow: `0 0 4px ${pctColor(userPct)}`,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: userPos,
            top: "-18px",
            transform: "translateX(-50%)",
            fontSize: "10px",
            fontWeight: 500,
            color: pctColor(userPct),
            whiteSpace: "nowrap",
          }}
        >
          You: +{userPct}%
        </div>
      </div>
    </div>
  );
}

export default function CompareCard({ pin, allPins, visible, onDismiss }: CompareCardProps) {
  const [show, setShow] = useState(false);
  const [render, setRender] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (visible) {
      setRender(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setShow(true));
      });
    } else {
      setShow(false);
      const t = setTimeout(() => setRender(false), 250);
      return () => clearTimeout(t);
    }
  }, [visible]);

  const stats = useMemo(() => {
    if (!pin) return null;
    const fsa = pin.postalCode;
    const province = fsaToProvince(fsa);
    const areaPins = allPins.filter((p) => p.postalCode === fsa);
    const provincePins = allPins.filter((p) => fsaToProvince(p.postalCode) === province);
    return {
      fsa,
      province,
      areaMedian: median(areaPins.map((p) => p.percentageChange)),
      provinceMedian: median(provincePins.map((p) => p.percentageChange)),
      nationalMedian: median(allPins.map((p) => p.percentageChange)),
      userPct: pin.percentageChange,
    };
  }, [pin, allPins]);

  if (!render || !stats || !pin) return null;

  const maxPct = 50;

  const handleCopyLink = () => {
    const url = `${window.location.origin}/area/${stats.fsa}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 35,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: show ? "auto" : "none",
      }}
    >
      {/* Backdrop */}
      <div
        onClick={onDismiss}
        style={{
          position: "absolute",
          inset: 0,
          background: show ? "rgba(0,0,0,0.08)" : "transparent",
          transition: "background 250ms ease",
        }}
      />
      {/* Card */}
      <div
        role="dialog"
        aria-label="Renewal comparison"
        style={{
          position: "relative",
          width: "360px",
          maxWidth: "calc(100vw - 32px)",
          background: "var(--bg-card)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-lg)",
          padding: "24px",
          fontFamily: "var(--font-sans)",
          transform: show ? "scale(1)" : "scale(0.96)",
          opacity: show ? 1 : 0,
          transition: "transform 250ms ease, opacity 250ms ease",
        }}
      >
        <button
          onClick={onDismiss}
          style={{ position: "absolute", top: "16px", right: "16px", background: "none", border: "none", cursor: "pointer", fontSize: "16px", color: "var(--text-tertiary)", lineHeight: 1 }}
          aria-label="Close"
        >
          ✕
        </button>

        <h3
          style={{
            fontFamily: "var(--font-serif)",
            fontStyle: "italic",
            fontSize: "16px",
            color: "var(--text-primary)",
            margin: "0 0 24px 0",
            textAlign: "center",
          }}
        >
          Here&apos;s how your renewal compares
        </h3>

        <div style={{ padding: "8px 0" }}>
          <BarIndicator
            label={`Your area (${stats.fsa})`}
            medianPct={stats.areaMedian}
            userPct={stats.userPct}
            maxPct={maxPct}
          />
          <BarIndicator
            label={`Your province (${stats.province})`}
            medianPct={stats.provinceMedian}
            userPct={stats.userPct}
            maxPct={maxPct}
          />
          <BarIndicator
            label="National"
            medianPct={stats.nationalMedian}
            userPct={stats.userPct}
            maxPct={maxPct}
          />
        </div>

        {/* Share link */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            marginTop: "16px",
            paddingTop: "16px",
            borderTop: "1px solid var(--border-default)",
          }}
        >
          <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
            Got friends with renewals? Share this
          </span>
          <button
            onClick={handleCopyLink}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              background: "none",
              border: "1px solid var(--border-default)",
              borderRadius: "var(--radius-pill)",
              padding: "4px 10px",
              cursor: "pointer",
              fontSize: "11px",
              color: copied ? "var(--accent-verified)" : "var(--text-primary)",
              fontWeight: 500,
              transition: "color var(--transition-fast)",
            }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
              <path d="M6 10L10 6M10 6V9M10 6H7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="2" y="2" width="12" height="12" rx="3" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            {copied ? "Copied!" : "Copy link"}
          </button>
        </div>

        <div style={{ textAlign: "center", marginTop: "12px" }}>
          <button
            onClick={onDismiss}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: "12px",
              color: "var(--text-tertiary)",
              textDecoration: "underline",
              textUnderlineOffset: "2px",
            }}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
