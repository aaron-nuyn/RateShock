"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import type { Pin } from "@/data/pins";

// ─── Summary generation (deterministic, no API call) ──────────────────

interface ClusterInsight {
  headline: string;
  details: string[];
  confidence: number; // 0–1
  sampleSize: number;
}

function generateSummary(pins: Pin[]): ClusterInsight {
  const n = pins.length;
  if (n === 0) return { headline: "No posts match the current filters.", details: [], confidence: 0, sampleSize: 0 };

  // Confidence scales with sample size: 3→0.3, 10→0.6, 25+→0.85
  const confidence = Math.min(0.85, 0.15 + n * 0.028);

  const changes = pins.map((p) => p.percentageChange).sort((a, b) => a - b);
  const median = changes[Math.floor(changes.length / 2)];
  const min = changes[0];
  const max = changes[changes.length - 1];
  const spread = max - min;

  // Provider breakdown
  const provCounts = new Map<string, number>();
  for (const p of pins) provCounts.set(p.provider, (provCounts.get(p.provider) ?? 0) + 1);
  const sortedProviders = [...provCounts.entries()].sort((a, b) => b[1] - a[1]);
  const topProvider = sortedProviders[0];
  const topProviderPct = Math.round((topProvider[1] / n) * 100);

  // Action breakdown
  const actionCounts = new Map<string, number>();
  for (const p of pins) actionCounts.set(p.action, (actionCounts.get(p.action) ?? 0) + 1);
  const switchingCount = (actionCounts.get("Actively shopping") ?? 0) + (actionCounts.get("Already switched") ?? 0);
  const switchingPct = Math.round((switchingCount / n) * 100);

  const verifiedCount = pins.filter((p) => p.verified).length;
  const verifiedPct = Math.round((verifiedCount / n) * 100);

  const cleanCount = pins.filter((p) => {
    if (p.insuranceType === "Auto") return p.atFaultClaims === 0 && (p.minorConvictions ?? 0) === 0;
    if (p.insuranceType === "Home") return p.homeClaims === 0;
    return false;
  }).length;

  // Headline
  let headline: string;
  if (median >= 25) {
    headline = `Steep increases in this area — median +${median}% across ${n} posts`;
  } else if (median >= 15) {
    headline = `Above-average increases here — median +${median}% from ${n} reports`;
  } else if (median >= 8) {
    headline = `Moderate increases — median +${median}% based on ${n} posts`;
  } else {
    headline = `Relatively mild increases — median +${median}% from ${n} reports`;
  }

  const details: string[] = [];

  if (topProviderPct >= 40) {
    details.push(`${topProvider[0]} dominates with ${topProviderPct}% of posts`);
  } else if (sortedProviders.length >= 2) {
    details.push(`Top providers: ${sortedProviders[0][0]} (${Math.round((sortedProviders[0][1] / n) * 100)}%) and ${sortedProviders[1][0]} (${Math.round((sortedProviders[1][1] / n) * 100)}%)`);
  }

  if (spread > 20) {
    details.push(`Wide range: +${min}% to +${max}% — experiences vary significantly`);
  } else if (spread <= 8 && n >= 3) {
    details.push(`Tight range: +${min}% to +${max}% — consistent across posts`);
  }

  if (switchingPct >= 50) {
    details.push(`${switchingPct}% are shopping or have already switched providers`);
  } else if (switchingPct >= 25) {
    details.push(`${switchingPct}% are considering or have made a switch`);
  }

  if (cleanCount > 0 && n >= 5) {
    const cleanPct = Math.round((cleanCount / n) * 100);
    if (cleanPct >= 60) {
      details.push(`${cleanPct}% report clean records — rate hikes aren't claims-driven`);
    }
  }

  if (verifiedCount > 0) {
    details.push(`${verifiedCount} of ${n} posts (${verifiedPct}%) are verified from renewal letters`);
  }

  return { headline, details, confidence, sampleSize: n };
}

// ─── Feedback state type ──────────────────────────────────────────────

type Feedback = "helpful" | "not-helpful" | null;

// ─── Props ────────────────────────────────────────────────────────────

interface ClusterSummaryProps {
  pins: Pin[];
  filterLabel?: string | null;
  clusterId?: string;
}

// ─── Component ────────────────────────────────────────────────────────

export default function ClusterSummary({ pins, filterLabel, clusterId }: ClusterSummaryProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [feedbackLocked, setFeedbackLocked] = useState(false);
  const [showThanks, setShowThanks] = useState(false);
  const thanksTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Persist feedback to localStorage
  const submitFeedback = useCallback((type: Feedback) => {
    if (feedbackLocked || !type) return;
    setFeedback(type);
    setFeedbackLocked(true);
    setShowThanks(true);

    // Store in localStorage
    try {
      const key = "rateshock_ai_feedback";
      const existing = JSON.parse(localStorage.getItem(key) ?? "[]");
      existing.push({ clusterId: clusterId ?? "unknown", helpful: type === "helpful", timestamp: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(existing));
    } catch { /* localStorage unavailable */ }

    // Revert label after 3s
    thanksTimer.current = setTimeout(() => setShowThanks(false), 3000);
  }, [feedbackLocked, clusterId]);

  // Cleanup timer
  useEffect(() => () => { if (thanksTimer.current) clearTimeout(thanksTimer.current); }, []);

  const insight = useMemo(() => generateSummary(pins), [pins]);

  const confColor =
    insight.confidence >= 0.6 ? "var(--accent-verified-fill, #4AADA1)" :
    insight.confidence >= 0.4 ? "var(--sentiment-3, #D4A843)" :
    "var(--text-tertiary, #999)";

  return (
    <div
      style={{
        background: "rgba(255,255,255,0.6)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        borderRadius: "var(--radius-md, 10px)",
        border: "1px solid var(--border-default, rgba(0,0,0,0.08))",
        padding: "12px 14px",
        marginBottom: "12px",
      }}
    >
      {/* Header: AI badge + collapse toggle */}
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          background: "none",
          border: "none",
          padding: 0,
          cursor: "pointer",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
            <path d="M8 1L9.5 6.5L15 8L9.5 9.5L8 15L6.5 9.5L1 8L6.5 6.5L8 1Z" fill="var(--text-tertiary, #999)" fillOpacity={0.6} />
          </svg>
          <span
            style={{
              fontFamily: "var(--font-sans, 'Inter', sans-serif)",
              fontSize: "11px",
              fontWeight: 600,
              color: "var(--text-secondary, #666)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            AI Summary
          </span>
          <span
            style={{
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "9px",
              color: "var(--text-tertiary, #999)",
              background: "rgba(0,0,0,0.04)",
              borderRadius: "3px",
              padding: "1px 4px",
            }}
          >
            generated from {insight.sampleSize} posts
          </span>
        </div>

        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          style={{
            flexShrink: 0,
            transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)",
            transition: "transform 150ms ease",
          }}
        >
          <path d="M3 4.5L6 7.5L9 4.5" stroke="var(--text-tertiary, #999)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Filter indicator */}
      {filterLabel && !collapsed && (
        <div
          style={{
            fontFamily: "var(--font-sans, 'Inter', sans-serif)",
            fontSize: "9px",
            color: "var(--accent-primary-text, #3A6B90)",
            marginTop: "4px",
          }}
        >
          Filtered: {filterLabel}
        </div>
      )}

      {!collapsed && (
        <div style={{ marginTop: "10px" }}>
          <p
            style={{
              fontFamily: "var(--font-serif, 'EB Garamond', serif)",
              fontSize: "14px",
              fontStyle: "italic",
              color: "var(--text-primary, #2B2B2B)",
              lineHeight: 1.5,
              margin: "0 0 8px 0",
            }}
          >
            {insight.headline}
          </p>

          {insight.details.length > 0 && (
            <ul style={{ margin: "0 0 10px 0", padding: "0 0 0 16px", listStyle: "none" }}>
              {insight.details.map((d, i) => (
                <li
                  key={i}
                  style={{
                    fontFamily: "var(--font-sans, 'Inter', sans-serif)",
                    fontSize: "12px",
                    color: "var(--text-secondary, #666)",
                    lineHeight: 1.6,
                    position: "relative",
                  }}
                >
                  <span style={{ position: "absolute", left: "-12px", color: "var(--text-tertiary, #999)" }}>·</span>
                  {d}
                </li>
              ))}
            </ul>
          )}

          {/* Confidence bar */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "10px" }}>
            <span style={{ fontFamily: "var(--font-mono, monospace)", fontSize: "9px", color: "var(--text-tertiary, #999)", textTransform: "uppercase", letterSpacing: "0.04em", flexShrink: 0 }}>
              Confidence
            </span>
            <div style={{ flex: 1, maxWidth: "60px", height: "3px", background: "rgba(0,0,0,0.06)", borderRadius: "2px", overflow: "hidden" }}>
              <div style={{ width: `${Math.round(insight.confidence * 100)}%`, height: "100%", background: confColor, borderRadius: "2px", transition: "width 300ms ease" }} />
            </div>
            <span style={{ fontFamily: "var(--font-mono, monospace)", fontSize: "9px", color: "var(--text-tertiary, #999)" }}>
              {Math.round(insight.confidence * 100)}%
            </span>
          </div>

          {/* Feedback row */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{
              fontFamily: "var(--font-serif, 'EB Garamond', serif)",
              fontSize: "11px",
              color: showThanks ? "var(--accent-primary-text, #3A6B90)" : "var(--text-tertiary, #999)",
              transition: "color 200ms ease",
              flexShrink: 0,
            }}>
              {showThanks ? "Thanks for the feedback" : "Was this helpful?"}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <FeedbackButton
                type="helpful"
                active={feedback === "helpful"}
                dimmed={feedbackLocked && feedback !== "helpful"}
                disabled={feedbackLocked}
                onClick={() => submitFeedback("helpful")}
              />
              <FeedbackButton
                type="not-helpful"
                active={feedback === "not-helpful"}
                dimmed={feedbackLocked && feedback !== "not-helpful"}
                disabled={feedbackLocked}
                onClick={() => submitFeedback("not-helpful")}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FeedbackButton({ type, active, dimmed, disabled, onClick }: {
  type: "helpful" | "not-helpful";
  active: boolean;
  dimmed: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const isUp = type === "helpful";
  const [hovered, setHovered] = useState(false);

  const bg = active
    ? (isUp ? "var(--accent-primary-light, #E3EDF4)" : "rgba(196,59,59,0.08)")
    : hovered && !disabled
      ? "var(--bg-hover, rgba(0,0,0,0.04))"
      : "transparent";

  const strokeColor = active
    ? (isUp ? "var(--accent-primary, #3A6B90)" : "var(--sentiment-5-text, #C03030)")
    : hovered && !disabled
      ? "var(--text-secondary, #666)"
      : "var(--text-tertiary, #999)";

  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-label={isUp ? "Helpful" : "Not helpful"}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: "28px", height: "28px",
        borderRadius: "var(--radius-sm, 8px)",
        background: bg,
        border: "none",
        cursor: disabled ? "default" : "pointer",
        display: "flex",
        alignItems: "center", justifyContent: "center",
        padding: 0,
        opacity: dimmed ? 0.3 : 1,
        transition: "background 150ms ease, opacity 200ms ease",
      }}
    >
      {isUp ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill={active ? strokeColor : "none"} stroke={strokeColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 22V11L2 11V22H7Z"/>
          <path d="M7 11L11 2C11.93 2 12.82 2.37 13.48 3.03C14.14 3.69 14.5 4.58 14.5 5.5V8H19.66C19.95 8 20.24 8.06 20.5 8.18C20.77 8.3 21 8.48 21.19 8.7C21.38 8.92 21.5 9.19 21.56 9.47C21.62 9.76 21.6 10.05 21.5 10.33L18.84 18.33C18.68 18.77 18.38 19.14 18 19.4C17.62 19.65 17.17 19.78 16.72 19.76H7"/>
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill={active ? strokeColor : "none"} stroke={strokeColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 2V13H22V2H17Z"/>
          <path d="M17 13L13 22C12.07 22 11.18 21.63 10.52 20.97C9.86 20.31 9.5 19.42 9.5 18.5V16H4.34C4.05 16 3.76 15.94 3.5 15.82C3.23 15.7 3 15.52 2.81 15.3C2.62 15.08 2.5 14.81 2.44 14.53C2.38 14.24 2.4 13.95 2.5 13.67L5.16 5.67C5.32 5.23 5.62 4.86 6 4.6C6.38 4.35 6.83 4.22 7.28 4.24H17"/>
        </svg>
      )}
    </button>
  );
}
