"use client";

import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { Pin, SENTIMENT_COLORS, samplePins } from "@/data/pins";

const SENTIMENT_TEXT_COLORS: Record<number, string> = {
  1: "var(--sentiment-1-text)",
  2: "var(--sentiment-2-text)",
  3: "var(--sentiment-3-text)",
  4: "var(--sentiment-4-text)",
  5: "var(--sentiment-5-text)",
};

interface DetailPanelProps {
  pin: Pin | null;
  onClose: () => void;
  isMobile?: boolean;
}

function timeAgo(date: Date): string {
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "1 day ago";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function computeAreaStats(fsa: string) {
  const areaPin = samplePins.filter((p) => p.postalCode === fsa);
  const count = areaPin.length;
  const verified = areaPin.filter((p) => p.verified).length;
  const changes = areaPin.map((p) => p.percentageChange).sort((a, b) => a - b);
  const median =
    changes.length === 0
      ? 0
      : changes.length % 2 === 1
        ? changes[Math.floor(changes.length / 2)]
        : Math.round((changes[Math.floor(changes.length / 2) - 1] + changes[Math.floor(changes.length / 2)]) / 2);
  return { count, verified, median };
}

function SentimentFace({ level, active, color }: { level: number; active: boolean; color: string }) {
  const strokeColor = active ? color : "rgba(0,0,0,0.12)";
  const fillColor = active ? color : "none";
  const fillOpacity = active ? 0.12 : 0;

  const mouths: Record<number, string> = {
    1: "M7 12.5Q9.5 15 12 12.5",
    2: "M7 13Q9.5 14 12 13",
    3: "M7 13H12",
    4: "M7 13.5Q9.5 12 12 13.5",
    5: "M7 14Q9.5 11.5 12 14",
  };

  return (
    <svg width="28" height="28" viewBox="0 0 19 19" style={{ display: "block" }}>
      <circle cx="9.5" cy="9.5" r="8" fill={fillColor} fillOpacity={fillOpacity} stroke={strokeColor} strokeWidth={active ? "1.5" : "1"} />
      <circle cx="7" cy="8.5" r="1" fill={strokeColor} />
      <circle cx="12" cy="8.5" r="1" fill={strokeColor} />
      <path d={mouths[level]} fill="none" stroke={strokeColor} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function ShieldIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}>
      <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="var(--accent-verified-fill)" />
      <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function DetailPanel({ pin, onClose, isMobile = false }: DetailPanelProps) {
  const [visible, setVisible] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);

  const [dragY, setDragY] = useState(0);
  const dragStartY = useRef(0);
  const isDragging = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pin) {
      setShouldRender(true);
      setDragY(0);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
    } else {
      setVisible(false);
      const timer = setTimeout(() => setShouldRender(false), 250);
      return () => clearTimeout(timer);
    }
  }, [pin]);

  // Dismiss on Escape key
  useEffect(() => {
    if (!pin) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [pin, onClose]);

  const areaStats = useMemo(() => {
    if (!pin) return null;
    return computeAreaStats(pin.postalCode);
  }, [pin]);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    isDragging.current = true;
    dragStartY.current = e.touches[0].clientY;
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging.current) return;
    const dy = e.touches[0].clientY - dragStartY.current;
    if (dy > 0) setDragY(dy);
  }, []);

  const onTouchEnd = useCallback(() => {
    isDragging.current = false;
    const panelHeight = panelRef.current?.offsetHeight ?? 300;
    if (dragY > panelHeight * 0.3) {
      onClose();
    }
    setDragY(0);
  }, [dragY, onClose]);

  if (!shouldRender || !pin) return null;

  const sentimentTextColor = SENTIMENT_TEXT_COLORS[pin.sentiment];
  const sentimentFillColor = SENTIMENT_COLORS[pin.sentiment];

  const narrowMobile = isMobile && typeof window !== "undefined" && window.innerWidth < 360;

  return (
    <>
      {/* Backdrop */}
      <div
        className="absolute inset-0"
        style={{
          zIndex: 20,
          background: visible ? "rgba(0,0,0,0.05)" : "transparent",
          transition: "background 250ms ease",
          pointerEvents: visible ? "auto" : "none",
        }}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-label={`Details for ${pin.displayName}`}
        style={{
          position: "absolute",
          bottom: 0,
          left: isMobile ? 0 : "50%",
          transform: isMobile
            ? `translateY(${visible ? dragY : window.innerHeight}px)`
            : `translateX(-50%) translateY(${visible ? "0" : "100%"})`,
          transition: isDragging.current ? "none" : "transform 250ms ease",
          zIndex: 30,
          width: isMobile ? "100%" : "480px",
          maxWidth: isMobile ? "100%" : "calc(100vw - 32px)",
          maxHeight: isMobile ? "70vh" : "none",
          overflowY: isMobile ? "auto" : "visible",
          pointerEvents: "auto",
        }}
        onTouchStart={isMobile ? onTouchStart : undefined}
        onTouchMove={isMobile ? onTouchMove : undefined}
        onTouchEnd={isMobile ? onTouchEnd : undefined}
      >
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: "var(--radius-lg) var(--radius-lg) 0 0",
            boxShadow: "0 -4px 24px rgba(0,0,0,0.08)",
            padding: isMobile ? "12px 20px 24px" : "24px",
            paddingBottom: isMobile ? "max(24px, env(safe-area-inset-bottom))" : "24px",
            fontFamily: "var(--font-sans)",
          }}
        >
          {/* Drag handle (mobile) */}
          {isMobile && (
            <div style={{ display: "flex", justifyContent: "center", marginBottom: "8px" }}>
              <div style={{ width: "40px", height: "4px", borderRadius: "2px", background: "rgba(0,0,0,0.15)" }} />
            </div>
          )}

          {/* Header row */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
            <span style={{ fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "18px", color: "var(--text-primary)" }}>
              {pin.displayName}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>{timeAgo(pin.timestamp)}</span>
              <button
                onClick={(e) => { e.stopPropagation(); onClose(); }}
                style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--text-tertiary)", padding: "0 2px", lineHeight: 1 }}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Sentiment faces + action chip */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
            <div style={{ display: "flex", gap: "4px" }}>
              {([1, 2, 3, 4, 5] as const).map((level) => (
                <SentimentFace key={level} level={level} active={pin.sentiment === level} color={SENTIMENT_COLORS[level]} />
              ))}
            </div>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 500,
                color: sentimentTextColor,
                border: `1px solid ${sentimentFillColor}`,
                borderRadius: "var(--radius-pill)",
                padding: "3px 10px",
                whiteSpace: "nowrap",
              }}
            >
              {pin.action}
            </span>
          </div>

          {/* Stats row */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: narrowMobile ? "1fr 1fr" : "1fr 1fr 1fr",
              gap: "1px",
              background: "var(--bg-muted)",
              borderRadius: "var(--radius-md)",
              overflow: "hidden",
              marginBottom: "16px",
            }}
          >
            <div style={{ background: "var(--bg-muted)", padding: "12px 14px" }}>
              <div style={{ fontSize: "9px", fontWeight: 500, textTransform: "uppercase", color: "var(--text-tertiary)", letterSpacing: "0.06em", marginBottom: "4px" }}>
                Increase
              </div>
              <div style={{ fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "22px", color: sentimentTextColor, lineHeight: 1.1 }}>
                +{pin.percentageChange}%
              </div>
            </div>
            <div style={{ background: "var(--bg-muted)", padding: "12px 14px" }}>
              <div style={{ fontSize: "9px", fontWeight: 500, textTransform: "uppercase", color: "var(--text-tertiary)", letterSpacing: "0.06em", marginBottom: "4px" }}>
                Provider
              </div>
              <div style={{ fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "16px", color: "var(--text-primary)", lineHeight: 1.2 }}>
                {pin.provider}
              </div>
            </div>
            <div style={{ background: "var(--bg-muted)", padding: "12px 14px" }}>
              <div style={{ fontSize: "9px", fontWeight: 500, textTransform: "uppercase", color: "var(--text-tertiary)", letterSpacing: "0.06em", marginBottom: "4px" }}>
                Type
              </div>
              <div style={{ fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "16px", color: "var(--text-primary)", lineHeight: 1.2 }}>
                {pin.insuranceType}
              </div>
            </div>
          </div>

          {/* Claims/driving history row */}
          {pin.insuranceType === "Auto" && (pin.atFaultClaims !== undefined || pin.minorConvictions !== undefined) && (
            <div style={{ fontFamily: "var(--font-serif)", fontSize: "12px", marginBottom: "16px" }}>
              {pin.atFaultClaims === 0 && (pin.minorConvictions === undefined || pin.minorConvictions === 0) ? (
                <span style={{ color: "var(--accent-verified)" }}>Clean record</span>
              ) : (
                <span style={{ color: "var(--text-tertiary)" }}>
                  {pin.atFaultClaims !== undefined && `${pin.atFaultClaims}${pin.atFaultClaims === 3 ? "+" : ""} at-fault claim${pin.atFaultClaims !== 1 ? "s" : ""}`}
                  {pin.atFaultClaims !== undefined && pin.minorConvictions !== undefined && " · "}
                  {pin.minorConvictions !== undefined && `${pin.minorConvictions}${pin.minorConvictions === 3 ? "+" : ""} minor conviction${pin.minorConvictions !== 1 ? "s" : ""}`}
                </span>
              )}
            </div>
          )}
          {pin.insuranceType === "Home" && pin.homeClaims !== undefined && (
            <div style={{ fontFamily: "var(--font-serif)", fontSize: "12px", marginBottom: "16px" }}>
              {pin.homeClaims === 0 ? (
                <span style={{ color: "var(--accent-verified)" }}>Claim-free</span>
              ) : (
                <span style={{ color: "var(--text-tertiary)" }}>
                  {pin.homeClaims}{pin.homeClaims === 3 ? "+" : ""} home claim{pin.homeClaims !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          )}

          {/* Verified section */}
          {pin.verified && pin.verifiedData && (
            <div
              style={{
                borderLeft: "3px solid var(--accent-verified-fill)",
                padding: isMobile ? "12px" : "12px 14px",
                marginBottom: "16px",
                background: "rgba(74,173,161,0.04)",
                borderRadius: "0 var(--radius-sm) var(--radius-sm) 0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                <ShieldIcon size={14} />
                <span style={{ fontSize: "13px", fontWeight: 500, color: "var(--accent-verified)" }}>Verified from renewal letter</span>
              </div>
              <div style={{ fontSize: "13px", color: "var(--text-primary)", marginBottom: "2px" }}>
                Previous: ${pin.verifiedData.previousPremium.toLocaleString()}/yr → Current: ${pin.verifiedData.currentPremium.toLocaleString()}/yr
              </div>
              <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                Policy period: {pin.verifiedData.policyPeriod}
              </div>
            </div>
          )}

          {/* Comment */}
          <div style={{ fontSize: "14px", fontWeight: 400, color: "var(--text-primary)", lineHeight: 1.6, marginBottom: "16px" }}>
            &ldquo;{pin.comment}&rdquo;
          </div>

          <div style={{ height: "1px", background: "var(--border-default)", marginBottom: "12px" }} />

          {/* Area context footer */}
          {areaStats && (
            <div style={{ fontSize: "11px", color: "var(--text-tertiary)" }}>
              In {pin.postalCode}: median increase +{areaStats.median}% · {areaStats.count} post{areaStats.count !== 1 ? "s" : ""} · {areaStats.verified} verified
            </div>
          )}
        </div>
      </div>
    </>
  );
}
