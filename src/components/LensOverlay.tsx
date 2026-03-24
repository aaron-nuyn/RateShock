"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Pin } from "@/data/pins";

// ─── Types ────────────────────────────────────────────────────────────

interface LensOverlayProps {
  active: boolean;
  screenX: number;
  screenY: number;
  insidePins: Pin[];
  allInsidePins: Pin[];
  filterActive: boolean;
  onFilterToggle: () => void;
  userPin: Pin | null;
  isMobile: boolean;
}

// ─── Content generation ──────────────────────────────────────────────

interface LensContent {
  verdict: string;
  providerInsight: string;
  neighbourAction: string;
  credibility: string;
  sentimentLevel: number; // 1–5
}

const SENTIMENT_TEXT_COLORS: Record<number, string> = {
  1: "var(--sentiment-1-text)",
  2: "var(--sentiment-2-text)",
  3: "var(--sentiment-3-text)",
  4: "var(--sentiment-4-text)",
  5: "var(--sentiment-5-text)",
};

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function sentimentForMedian(med: number): number {
  if (med < 8) return 1;
  if (med < 15) return 2;
  if (med < 25) return 3;
  if (med < 35) return 4;
  return 5;
}

function mostCommonProvider(pins: Pin[]): { name: string; count: number } {
  const counts = new Map<string, number>();
  for (const p of pins) {
    counts.set(p.provider, (counts.get(p.provider) ?? 0) + 1);
  }
  let best = "";
  let bestN = 0;
  for (const [prov, n] of counts) {
    if (n > bestN) { best = prov; bestN = n; }
  }
  return { name: best, count: bestN };
}

function trendWord(pins: Pin[]): string {
  // Compare first half vs second half of posts by timestamp
  if (pins.length < 4) return "";
  const sorted = [...pins].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  const halfIdx = Math.floor(sorted.length / 2);
  const earlyMed = median(sorted.slice(0, halfIdx).map((p) => p.percentageChange));
  const lateMed = median(sorted.slice(halfIdx).map((p) => p.percentageChange));
  const diff = lateMed - earlyMed;
  if (diff > 4) return "climbing";
  if (diff < -4) return "easing";
  return "holding steady";
}

/**
 * Generate human-readable lens content from the visible pins.
 * Two modes: browsing (no userPin) and personal (userPin exists).
 */
function generateLensContent(
  pins: Pin[],
  allPins: Pin[],
  userPin: Pin | null,
  filterActive: boolean,
): LensContent | null {
  if (pins.length === 0) return null;

  const changes = pins.map((p) => p.percentageChange);
  const med = median(changes);
  const sent = sentimentForMedian(med);
  const count = pins.length;
  const totalCount = allPins.length;
  const trend = trendWord(pins);
  const topProvider = mostCommonProvider(pins);

  // ── Question 1: "Is this normal?" ──
  let verdict: string;
  if (userPin) {
    // Personal mode
    const userChange = userPin.percentageChange;
    const diff = userChange - med;
    if (Math.abs(diff) <= 3) {
      verdict = `Your +${userChange}% is right in line with this area`;
    } else if (diff > 0) {
      verdict = `Your +${userChange}% is above the +${med}% typical here`;
    } else {
      verdict = `Your +${userChange}% is below the +${med}% typical here`;
    }
  } else {
    // Browsing mode
    if (med <= 5) {
      verdict = `Rates here are barely moving — median +${med}%`;
    } else if (med <= 15) {
      verdict = `Moderate increases around here — median +${med}%`;
    } else if (med <= 25) {
      verdict = `Rates are rising noticeably — median +${med}%`;
    } else {
      verdict = `Sharp increases in this area — median +${med}%`;
    }
  }
  // Append trend if available
  if (trend) {
    verdict += `, ${trend}`;
  }

  // ── Question 2: "Is it my provider?" ──
  let providerInsight: string;
  const providerShare = Math.round((topProvider.count / count) * 100);
  if (userPin) {
    const userProviderPins = pins.filter((p) => p.provider === userPin.provider);
    if (userProviderPins.length >= 2) {
      const provMed = median(userProviderPins.map((p) => p.percentageChange));
      const diff = provMed - med;
      if (diff > 3) {
        providerInsight = `${userPin.provider} is running +${provMed}%, higher than neighbours`;
      } else if (diff < -3) {
        providerInsight = `${userPin.provider} is at +${provMed}%, actually lower than most here`;
      } else {
        providerInsight = `${userPin.provider} is tracking the area average`;
      }
    } else {
      providerInsight = `${topProvider.name} is most common here (${providerShare}%)`;
    }
  } else {
    providerInsight = `${topProvider.name} is most common here (${providerShare}%)`;
  }

  // ── Question 3: "What are people doing?" ──
  const shoppers = pins.filter(
    (p) => p.action === "Actively shopping" || p.action === "Already switched"
  );
  const switched = pins.filter((p) => p.action === "Already switched");
  const shopperPct = Math.round((shoppers.length / count) * 100);

  let neighbourAction: string;
  if (shoppers.length === 0) {
    neighbourAction = "Most people here are staying put for now";
  } else if (switched.length > 0 && switched.length >= shoppers.length * 0.4) {
    neighbourAction = `${shopperPct}% are shopping — many already switched`;
  } else if (shopperPct >= 40) {
    neighbourAction = `${shopperPct}% are actively shopping around`;
  } else {
    neighbourAction = `${shopperPct}% are looking at other options`;
  }

  // ── Credibility footer ──
  let credibility: string;
  if (filterActive && totalCount > count) {
    credibility = `${count} of ${totalCount} posts match`;
  } else {
    credibility = `Based on ${count} post${count !== 1 ? "s" : ""} nearby`;
  }

  return { verdict, providerInsight, neighbourAction, credibility, sentimentLevel: sent };
}

// ─── Stem connector ──────────────────────────────────────────────────

function Stem() {
  return (
    <div style={{
      width: "1px",
      height: "8px",
      background: "rgba(58, 107, 144, 0.25)",
      margin: "0 auto",
      flexShrink: 0,
    }} />
  );
}

// ─── Main Component ──────────────────────────────────────────────────

export default function LensOverlay({
  active,
  screenX,
  screenY,
  insidePins,
  allInsidePins,
  filterActive,
  onFilterToggle,
  userPin,
  isMobile,
}: LensOverlayProps) {
  const SIZE = isMobile ? 210 : 260;
  const HALF = SIZE / 2;
  const SHELF_W = 220;

  // ── Reduced motion ──
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // ── Activation animation phase ──
  const [phase, setPhase] = useState<"hidden" | "entering" | "visible" | "exiting">("hidden");
  const phaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);

    if (active) {
      if (reducedMotion) {
        setPhase("visible");
      } else {
        setPhase("entering");
        phaseTimerRef.current = setTimeout(() => setPhase("visible"), 350);
      }
    } else {
      if (phase === "hidden") return;
      if (reducedMotion) {
        setPhase("hidden");
      } else {
        setPhase("exiting");
        phaseTimerRef.current = setTimeout(() => setPhase("hidden"), 250);
      }
    }
    return () => { if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reducedMotion]);

  // ── Idle glow pulse ──
  const [isMoving, setIsMoving] = useState(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [glowPhase, setGlowPhase] = useState(0);
  const glowRafRef = useRef<number>(0);

  useEffect(() => {
    if (!active || reducedMotion) return;

    const dx = Math.abs(screenX - lastPosRef.current.x);
    const dy = Math.abs(screenY - lastPosRef.current.y);
    lastPosRef.current = { x: screenX, y: screenY };

    if (dx > 2 || dy > 2) {
      setIsMoving(true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => setIsMoving(false), 1000);
    }
  }, [screenX, screenY, active, reducedMotion]);

  useEffect(() => {
    if (reducedMotion || phase !== "visible") {
      setGlowPhase(0);
      return;
    }
    if (isMoving) {
      cancelAnimationFrame(glowRafRef.current);
      setGlowPhase(0);
      return;
    }

    const start = performance.now();
    function animate() {
      const elapsed = (performance.now() - start) / 1000;
      setGlowPhase((Math.sin(elapsed * (2 * Math.PI / 3)) + 1) / 2);
      glowRafRef.current = requestAnimationFrame(animate);
    }
    glowRafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(glowRafRef.current);
  }, [isMoving, reducedMotion, phase]);

  const glowOpacity = (reducedMotion || isMoving || phase !== "visible")
    ? 0.12
    : 0.08 + glowPhase * 0.10;

  // ── Content generation ──
  const content = useMemo(
    () => generateLensContent(insidePins, allInsidePins, userPin, filterActive),
    [insidePins, allInsidePins, userPin, filterActive],
  );

  // ── Content crossfade on filter toggle ──
  const [contentOpacity, setContentOpacity] = useState(1);
  const prevFilterRef = useRef(filterActive);
  useEffect(() => {
    if (prevFilterRef.current !== filterActive) {
      prevFilterRef.current = filterActive;
      setContentOpacity(0);
      const t = setTimeout(() => setContentOpacity(1), 50);
      return () => clearTimeout(t);
    }
  }, [filterActive]);

  // ── Shelf sizing ──
  const hasContent = content !== null;
  const shelfMaxHeight = hasContent ? 140 : 0;

  if (phase === "hidden") return null;

  // ── Animation styles per phase ──
  const isEntering = phase === "entering";
  const isExiting = phase === "exiting";

  let ringScale = 1;
  let ringOpacity = 1;
  if (isEntering) { ringScale = 1.05; ringOpacity = 1; }
  if (isExiting) { ringScale = 0.95; ringOpacity = 0; }

  const shelfEnterDelay = isEntering ? "100ms" : "0ms";
  const bottomEnterDelay = isEntering ? "150ms" : "0ms";
  const shelfExitDuration = isExiting ? "100ms" : "250ms";

  const ringDuration = reducedMotion ? "0ms" : (isEntering ? "350ms" : "150ms");
  const shelfDuration = reducedMotion ? "0ms" : shelfExitDuration;

  // Filter label text with crossfade between modes
  const filterLabel = userPin ? "Drivers like me" : "Clean record only";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 15,
        pointerEvents: "none",
      }}
    >
      {/* ─── Unified lens assembly ─── */}
      <div
        style={{
          position: "absolute",
          transform: `translate(${screenX}px, ${screenY}px)`,
          willChange: "transform",
          pointerEvents: "none",
        }}
      >
        {/* ─── Top shelf + stem ─── */}
        <div
          style={{
            position: "absolute",
            left: `${-SHELF_W / 2}px`,
            bottom: `${HALF + 8}px`,
            width: `${SHELF_W}px`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            opacity: isExiting ? 0 : (isEntering ? 0 : 1),
            transform: isExiting
              ? "translateY(-4px)"
              : isEntering
                ? "translateY(-8px)"
                : "translateY(0)",
            transition: `opacity ${shelfDuration} ease ${shelfEnterDelay}, transform ${shelfDuration} ease ${shelfEnterDelay}`,
            pointerEvents: "none",
          }}
        >
          {/* Shelf card */}
          <div
            style={{
              width: "100%",
              maxHeight: `${shelfMaxHeight}px`,
              overflow: "hidden",
              background: "rgba(255, 255, 255, 0.88)",
              backdropFilter: "blur(16px) saturate(1.2)",
              WebkitBackdropFilter: "blur(16px) saturate(1.2)",
              borderRadius: "16px 16px 8px 8px",
              border: "1px solid rgba(255, 255, 255, 0.5)",
              boxShadow: "0 4px 20px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.03)",
              padding: hasContent ? "14px 16px 12px" : "0 16px",
              transition: reducedMotion ? "none" : "max-height 250ms ease, padding 250ms ease",
            }}
          >
            {content && (
              <div style={{
                opacity: contentOpacity,
                transition: reducedMotion ? "none" : "opacity 150ms ease",
              }}>
                {/* Question 1 — Verdict */}
                <div style={{
                  fontFamily: "var(--font-serif)",
                  fontStyle: "italic",
                  fontSize: "14px",
                  fontWeight: 500,
                  color: SENTIMENT_TEXT_COLORS[content.sentimentLevel],
                  lineHeight: 1.35,
                  textAlign: "left",
                }}>
                  {content.verdict}
                </div>

                {/* Divider */}
                <div style={{
                  height: "1px",
                  background: "rgba(0, 0, 0, 0.06)",
                  margin: "8px 0 7px",
                }} />

                {/* Question 2 — Provider insight */}
                <div style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "11.5px",
                  color: "var(--text-secondary)",
                  lineHeight: 1.35,
                  textAlign: "left",
                }}>
                  {content.providerInsight}
                </div>

                {/* Question 3 — Neighbour action */}
                <div style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "11.5px",
                  color: "var(--text-secondary)",
                  lineHeight: 1.35,
                  textAlign: "left",
                  marginTop: "3px",
                }}>
                  {content.neighbourAction}
                </div>

                {/* Credibility footer */}
                <div style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "10px",
                  color: "var(--text-muted)",
                  lineHeight: 1.3,
                  textAlign: "left",
                  marginTop: "6px",
                  fontStyle: "italic",
                }}>
                  {content.credibility}
                </div>
              </div>
            )}
          </div>

          {/* Stem connecting shelf to ring */}
          <Stem />
        </div>

        {/* ─── Lens ring ─── */}
        <div
          style={{
            position: "absolute",
            width: `${SIZE}px`,
            height: `${SIZE}px`,
            left: `${-HALF}px`,
            top: `${-HALF}px`,
            borderRadius: "50%",
            border: "none",
            background: "transparent",
            backdropFilter: "contrast(1.08) saturate(1.15)",
            WebkitBackdropFilter: "contrast(1.08) saturate(1.15)",
            boxShadow: [
              "inset 0 0 0 1.5px rgba(255, 255, 255, 0.5)",
              "0 0 0 2.5px rgba(58, 107, 144, 0.45)",
              `0 0 12px 2px rgba(58, 107, 144, ${glowOpacity})`,
              "0 0 0 4000px rgba(0, 0, 0, 0.08)",
            ].join(", "),
            transform: `scale(${ringScale})`,
            opacity: ringOpacity,
            transition: `transform ${ringDuration} cubic-bezier(0.34, 1.56, 0.64, 1), opacity ${ringDuration} ease`,
            pointerEvents: "none",
          }}
        />

        {/* ─── Bottom shelf (filter toggle) + stem ─── */}
        <div
          style={{
            position: "absolute",
            left: `${-90}px`,
            top: `${HALF + 8}px`,
            width: "180px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            opacity: isExiting ? 0 : (isEntering ? 0 : 1),
            transform: isExiting
              ? "translateY(4px)"
              : isEntering
                ? "translateY(8px)"
                : "translateY(0)",
            transition: `opacity ${shelfDuration} ease ${bottomEnterDelay}, transform ${shelfDuration} ease ${bottomEnterDelay}`,
          }}
        >
          {/* Stem */}
          <Stem />

          {/* Toggle pill */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              height: "30px",
              padding: "0 12px",
              background: "rgba(255, 255, 255, 0.88)",
              backdropFilter: "blur(16px) saturate(1.2)",
              WebkitBackdropFilter: "blur(16px) saturate(1.2)",
              borderRadius: "8px 8px 16px 16px",
              border: filterActive
                ? "1px solid rgba(58, 107, 144, 0.3)"
                : "1px solid rgba(255, 255, 255, 0.5)",
              boxShadow: "0 4px 20px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.03)",
              cursor: "pointer",
              pointerEvents: "auto",
              userSelect: "none",
              transition: "border-color 200ms ease",
            }}
            onClick={(e) => {
              e.stopPropagation();
              onFilterToggle();
            }}
          >
            {/* Custom checkbox */}
            <div
              style={{
                width: "14px",
                height: "14px",
                borderRadius: "4px",
                border: filterActive
                  ? "none"
                  : "1px solid var(--border-input)",
                background: filterActive ? "var(--accent-primary)" : "transparent",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                transition: "background 150ms ease, border-color 150ms ease",
              }}
            >
              {filterActive && (
                <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
                  <path d="M2 5.5L4 7.5L8 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </div>

            {/* Label — switches between modes */}
            <span style={{
              fontFamily: "var(--font-serif)",
              fontSize: "11px",
              color: filterActive ? "#34607F" : "var(--text-secondary)",
              fontStyle: "italic",
              lineHeight: 1,
              whiteSpace: "nowrap",
              transition: "color 200ms ease",
            }}>
              {filterLabel}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
