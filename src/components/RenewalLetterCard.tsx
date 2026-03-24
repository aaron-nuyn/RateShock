"use client";

import { useRef } from "react";
import { SENTIMENT_COLORS, type Pin } from "@/data/pins";

// ─── Sentiment text colors ───────────────────────────────────────────

const SENTIMENT_TEXT_COLORS: Record<number, string> = {
  1: "var(--sentiment-1-text, #277A6F)",
  2: "var(--sentiment-2-text, #4A7A3A)",
  3: "var(--sentiment-3-text, #8A7230)",
  4: "var(--sentiment-4-text, #9A5528)",
  5: "var(--sentiment-5-text, #B03030)",
};

// ─── Helpers ──────────────────────────────────────────────────────────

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

function shortRecord(pin: Pin): string | null {
  if (pin.insuranceType === "Auto") {
    if (pin.atFaultClaims === undefined) return null;
    if (pin.atFaultClaims === 0 && (pin.minorConvictions ?? 0) === 0) return "Clean record";
    if (pin.atFaultClaims === 1) return "1 claim";
    if (pin.atFaultClaims >= 2) return `${pin.atFaultClaims}${pin.atFaultClaims === 3 ? "+" : ""} claims`;
    return null;
  }
  if (pin.insuranceType === "Home") {
    if (pin.homeClaims === undefined) return null;
    if (pin.homeClaims === 0) return "Claim-free";
    return `${pin.homeClaims}${pin.homeClaims === 3 ? "+" : ""} claim${pin.homeClaims !== 1 ? "s" : ""}`;
  }
  return null;
}

function fullRecord(pin: Pin): string | null {
  if (pin.insuranceType === "Auto") {
    if (pin.atFaultClaims === undefined) return null;
    if (pin.atFaultClaims === 0 && (pin.minorConvictions ?? 0) === 0) {
      return "Clean — 0 claims, 0 convictions";
    }
    const parts: string[] = [];
    parts.push(`${pin.atFaultClaims}${pin.atFaultClaims === 3 ? "+" : ""} at-fault claim${pin.atFaultClaims !== 1 ? "s" : ""}`);
    if (pin.minorConvictions !== undefined) {
      parts.push(`${pin.minorConvictions}${pin.minorConvictions === 3 ? "+" : ""} conviction${pin.minorConvictions !== 1 ? "s" : ""}`);
    }
    return parts.join(", ");
  }
  if (pin.insuranceType === "Home") {
    if (pin.homeClaims === undefined) return null;
    if (pin.homeClaims === 0) return "Claim-free";
    return `${pin.homeClaims}${pin.homeClaims === 3 ? "+" : ""} home claim${pin.homeClaims !== 1 ? "s" : ""}`;
  }
  return null;
}

// ─── Props ────────────────────────────────────────────────────────────

interface RenewalLetterCardProps {
  pin: Pin;
  expanded: boolean;
  onToggle: () => void;
  isMobile?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────

export default function RenewalLetterCard({
  pin,
  expanded,
  onToggle,
  isMobile = false,
}: RenewalLetterCardProps) {
  const sentimentFill = SENTIMENT_COLORS[pin.sentiment];
  const sentimentText = SENTIMENT_TEXT_COLORS[pin.sentiment];
  const record = shortRecord(pin);
  const contentRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  return (
    <div
      style={{
        background: "#F8F6F1",
        borderRadius: "2px",
        position: "relative",
        overflow: "hidden",
        boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        cursor: "pointer",
        transition: "box-shadow 150ms ease, background 150ms ease",
      }}
      onClick={onToggle}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }}
      onMouseEnter={(e) => { if (!isMobile) e.currentTarget.style.background = "#F3F1EC"; }}
      onMouseLeave={(e) => { if (!isMobile) e.currentTarget.style.background = "#F8F6F1"; }}
    >
      {/* Sentiment left-border strip */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          bottom: 0,
          width: "4px",
          background: sentimentFill,
        }}
      />

      {/* Paper noise overlay */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22n%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.65%22 numOctaves=%223%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22 opacity=%220.03%22/%3E%3C/svg%3E')",
          pointerEvents: "none",
        }}
      />

      {/* ─── Collapsed view (always visible) ─── */}
      <div style={{ padding: "10px 14px 10px 18px", position: "relative" }}>
        {/* Row 1: Provider · Vehicle    +XX% */}
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "4px" }}>
          <div style={{ flex: 1, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
            <span
              style={{
                fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--text-primary, #2B2B2B)",
              }}
            >
              {pin.provider}
            </span>
            {pin.displayName && (
              <span
                style={{
                  fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                  fontSize: "13px",
                  color: "var(--text-secondary, #666)",
                }}
              >
                {" · "}{pin.displayName}
              </span>
            )}
          </div>
          <span
            style={{
              fontFamily: "var(--font-serif, 'EB Garamond', serif)",
              fontStyle: "italic",
              fontSize: "20px",
              fontWeight: 600,
              color: sentimentText,
              lineHeight: 1,
              marginLeft: "12px",
              flexShrink: 0,
            }}
          >
            +{pin.percentageChange}%
          </span>
        </div>

        {/* Row 2: Record · Coverage    🛡 timestamp */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ flex: 1, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
            {record && (
              <span
                style={{
                  fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                  fontSize: "11px",
                  color: record === "Clean record" || record === "Claim-free"
                    ? "var(--accent-verified, #277A6F)"
                    : "var(--text-tertiary, #999)",
                }}
              >
                {record}
              </span>
            )}
            <span
              style={{
                fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                fontSize: "11px",
                color: "var(--text-tertiary, #999)",
              }}
            >
              {record ? " · " : ""}{pin.insuranceType}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "4px", flexShrink: 0, marginLeft: "8px" }}>
            {pin.verified && (
              <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="var(--accent-verified-fill, #4AADA1)" />
                <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            <span
              style={{
                fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                fontSize: "11px",
                color: "var(--text-tertiary, #999)",
              }}
            >
              {timeAgo(pin.timestamp)}
            </span>
          </div>
        </div>
      </div>

      {/* ─── Expanded view (animated) ─── */}
      <div
        ref={wrapperRef}
        style={{
          maxHeight: expanded ? "600px" : "0px",
          opacity: expanded ? 1 : 0,
          overflow: "hidden",
          transition: expanded
            ? "max-height 250ms ease-out, opacity 200ms ease-out 50ms"
            : "opacity 100ms ease-in, max-height 150ms ease-in 100ms",
        }}
      >
        <div ref={contentRef} style={{ padding: isMobile ? "0 14px 14px 18px" : "0 18px 16px 22px" }}>
          {/* Divider */}
          <div style={{ height: "1px", background: "rgba(0,0,0,0.08)", margin: "4px 0 12px" }} />

          {/* Document header */}
          <div
            style={{
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "9px",
              fontWeight: 600,
              color: "var(--text-tertiary, #999)",
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              marginBottom: "10px",
            }}
          >
            Insurance Renewal Summary
          </div>

          {/* Field rows */}
          <div style={{ display: "grid", gridTemplateColumns: `${isMobile ? "80px" : "100px"} 1fr`, gap: "4px 8px", marginBottom: "12px" }}>
            <ExpandedField label="Policyholder" value={`Driver in ${pin.postalCode}`} />
            <ExpandedField label="Provider" value={pin.provider} />
            {pin.displayName && <ExpandedField label="Vehicle" value={pin.displayName} />}
            <ExpandedField label="Coverage" value={pin.insuranceType === "Auto" ? "Auto" : "Home"} />
            {fullRecord(pin) && <ExpandedField label="Record" value={fullRecord(pin)!} />}
            <ExpandedField label="Action" value={pin.action} />
          </div>

          {/* Divider */}
          <div style={{ height: "1px", background: "rgba(0,0,0,0.08)", margin: "0 0 12px" }} />

          {/* Premium change section */}
          <div
            style={{
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "9px",
              fontWeight: 600,
              color: "var(--text-tertiary, #999)",
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              marginBottom: "6px",
            }}
          >
            Premium Change
          </div>
          <div style={{ textAlign: "center", margin: "8px 0" }}>
            <div
              style={{
                fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                fontStyle: "italic",
                fontSize: "28px",
                fontWeight: 600,
                color: sentimentText,
                lineHeight: 1,
              }}
            >
              +{pin.percentageChange}%
            </div>
            {pin.verified && pin.verifiedData && (
              <div
                style={{
                  fontFamily: "var(--font-mono, monospace)",
                  fontSize: "12px",
                  color: "var(--text-secondary, #666)",
                  marginTop: "4px",
                }}
              >
                ${pin.verifiedData.previousPremium.toLocaleString()} → ${pin.verifiedData.currentPremium.toLocaleString()}/yr
              </div>
            )}
          </div>

          {/* Divider */}
          <div style={{ height: "1px", background: "rgba(0,0,0,0.08)", margin: "12px 0" }} />

          {/* Comment */}
          <div
            style={{
              fontFamily: "var(--font-serif, 'EB Garamond', serif)",
              fontSize: "14px",
              fontStyle: "italic",
              color: "var(--text-primary, #2B2B2B)",
              lineHeight: 1.6,
              marginBottom: "12px",
            }}
          >
            &ldquo;{pin.comment}&rdquo;
          </div>

          {/* Footer: verified badge + timestamp */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "12px" }}>
            {pin.verified && (
              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                  <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="var(--accent-verified-fill, #4AADA1)" />
                  <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span
                  style={{
                    fontFamily: "var(--font-mono, monospace)",
                    fontSize: "10px",
                    fontWeight: 600,
                    color: "var(--accent-verified, #277A6F)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  Verified
                </span>
              </div>
            )}
            <span
              style={{
                fontFamily: "var(--font-serif, 'EB Garamond', serif)",
                fontSize: "11px",
                color: "var(--text-tertiary, #999)",
              }}
            >
              {timeAgo(pin.timestamp)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Expanded field row ───────────────────────────────────────────────

function ExpandedField({ label, value }: { label: string; value: string }) {
  return (
    <>
      <span
        style={{
          fontFamily: "var(--font-mono, monospace)",
          fontSize: "10px",
          color: "var(--text-tertiary, #999)",
          textTransform: "uppercase",
          letterSpacing: "0.04em",
          lineHeight: 1.8,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: "var(--font-serif, 'EB Garamond', serif)",
          fontSize: "13px",
          color: "var(--text-primary, #2B2B2B)",
          lineHeight: 1.8,
        }}
      >
        {value}
      </span>
    </>
  );
}
