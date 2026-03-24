"use client";

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { SENTIMENT_COLORS } from "@/data/pins";

// ─── Sentiment text colors (WCAG AA on white) ───
const SENTIMENT_TEXT_COLORS: Record<number, string> = {
  1: "var(--sentiment-1-text)",
  2: "var(--sentiment-2-text)",
  3: "var(--sentiment-3-text)",
  4: "var(--sentiment-4-text)",
  5: "var(--sentiment-5-text)",
};

// ─── Shared styles ───
const labelStyle: React.CSSProperties = {
  fontFamily: "var(--font-sans)",
  fontWeight: 500,
  fontSize: "12px",
  color: "var(--text-secondary)",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  marginBottom: "6px",
  display: "block",
};

const inputStyle: React.CSSProperties = {
  fontFamily: "var(--font-sans)",
  fontSize: "14px",
  fontWeight: 400,
  color: "var(--text-primary)",
  background: "var(--bg-input)",
  border: "1px solid var(--border-input)",
  borderRadius: "var(--radius-md)",
  height: "44px",
  padding: "0 16px",
  outline: "none",
  boxSizing: "border-box",
};

// ─── Provider list ───
const PROVIDERS = [
  "Intact", "Aviva", "TD Insurance", "Desjardins", "The Co-operators",
  "Wawanesa", "Economical / Definity", "RSA", "Allstate", "CAA",
  "Belairdirect", "ICBC", "SGI", "MPI", "Sonnet", "Beneva",
  "La Capitale", "Promutuel", "SSQ Insurance", "AMA Insurance", "Other",
];

const SENTIMENT_LABELS = ["Content", "Okay", "Annoyed", "Frustrated", "Furious"];

const MOUTH_PATHS: Record<number, string> = {
  1: "M7 12.5Q9.5 15 12 12.5",
  2: "M7 13Q9.5 14 12 13",
  3: "M7 13H12",
  4: "M7 13.5Q9.5 12 12 13.5",
  5: "M7 14Q9.5 11.5 12 14",
};

// ─── Color interpolation for percentage slider (text-safe variants) ───
function pctToColor(pct: number): string {
  const stops = [
    { pct: 0, r: 39, g: 122, b: 111 },   // --sentiment-1-text
    { pct: 12, r: 90, g: 138, b: 60 },    // --sentiment-2-text
    { pct: 25, r: 158, g: 123, b: 31 },   // --sentiment-3-text
    { pct: 37, r: 180, g: 90, b: 30 },    // --sentiment-4-text
    { pct: 50, r: 192, g: 48, b: 48 },    // --sentiment-5-text
  ];
  const clamped = Math.min(50, Math.max(0, pct));
  let i = 0;
  for (; i < stops.length - 1; i++) {
    if (clamped <= stops[i + 1].pct) break;
  }
  const a = stops[i];
  const b = stops[Math.min(i + 1, stops.length - 1)];
  const t = a.pct === b.pct ? 0 : (clamped - a.pct) / (b.pct - a.pct);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r},${g},${bl})`;
}

// ─── Exports ───

export interface PostFormData {
  postalCode: string;
  insuranceType: "Auto" | "Home";
  provider: string;
  percentageChange: number;
  sentiment: 1 | 2 | 3 | 4 | 5;
  action: "Staying" | "Considering switching" | "Actively shopping" | "Already switched";
  comment: string;

  // Auto-specific (optional)
  atFaultClaims?: 0 | 1 | 2 | 3;
  minorConvictions?: 0 | 1 | 2 | 3;

  // Home-specific (optional)
  homeClaims?: 0 | 1 | 2 | 3;
}

interface PostFormFieldsProps {
  data: PostFormData;
  onChange: (data: PostFormData) => void;
  postalCodeError?: string;
  onPostalCodeBlur?: () => void;
  isMobile?: boolean;
  lockedPercentage?: number;
  lockedProvider?: string;
}

// Pill toggle shared by insurance type and action pills
function Pill({
  label,
  selected,
  onClick,
  style,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontFamily: "var(--font-sans)",
        fontWeight: 500,
        fontSize: "13px",
        color: selected ? "var(--text-on-accent)" : "var(--text-secondary)",
        background: selected ? "var(--accent-primary)" : "transparent",
        border: selected ? "1px solid var(--accent-primary)" : "1px solid var(--border-input)",
        borderRadius: "var(--radius-pill)",
        height: "36px",
        padding: "0 16px",
        cursor: "pointer",
        transition: "all var(--transition-fast)",
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {label}
    </button>
  );
}

// Small count pill for claims selectors
function CountPill({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontFamily: "var(--font-sans)",
        fontWeight: 500,
        fontSize: "13px",
        color: selected ? "var(--text-on-accent)" : "var(--text-primary)",
        background: selected ? "var(--text-primary)" : "var(--bg-input)",
        border: selected ? "1px solid var(--text-primary)" : "1px solid var(--border-input)",
        borderRadius: "var(--radius-pill)",
        width: "40px",
        height: "34px",
        padding: 0,
        cursor: "pointer",
        transition: "all var(--transition-fast)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {label}
    </button>
  );
}

// Animated claims history section
function ClaimsHistorySection({
  insuranceType,
  data,
  onChange,
  isMobile,
}: {
  insuranceType: "Auto" | "Home";
  data: PostFormData;
  onChange: (data: PostFormData) => void;
  isMobile: boolean;
}) {
  const [animState, setAnimState] = useState<"visible" | "collapsing" | "expanding">("visible");
  const [displayType, setDisplayType] = useState(insuranceType);
  const contentRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState<number | "auto">("auto");

  useEffect(() => {
    if (insuranceType !== displayType) {
      // Collapse outgoing
      if (contentRef.current) {
        setContentHeight(contentRef.current.scrollHeight);
      }
      setAnimState("collapsing");

      const collapseTimer = setTimeout(() => {
        setDisplayType(insuranceType);
        setContentHeight(0);
        setAnimState("expanding");

        // Measure and expand incoming after next frame
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (contentRef.current) {
              setContentHeight(contentRef.current.scrollHeight);
            }
            const expandTimer = setTimeout(() => {
              setContentHeight("auto");
              setAnimState("visible");
            }, 250);
            return () => clearTimeout(expandTimer);
          });
        });
      }, 200);

      return () => clearTimeout(collapseTimer);
    }
  }, [insuranceType, displayType]);

  const opacity = animState === "collapsing" ? 0 : 1;
  const height = animState === "collapsing" ? 0 : contentHeight;

  const COUNTS = [0, 1, 2, 3] as const;
  const COUNT_LABELS = ["0", "1", "2", "3+"];

  return (
    <div
      style={{
        overflow: "hidden",
        height: typeof height === "number" ? `${height}px` : "auto",
        opacity,
        transition: animState === "collapsing"
          ? "height 200ms ease-in, opacity 200ms ease-in"
          : animState === "expanding"
            ? "height 250ms ease-out 50ms, opacity 250ms ease-out 50ms"
            : "none",
      }}
    >
      <div ref={contentRef}>
        {/* Section label */}
        <div style={{ marginTop: "14px" }}>
          <div style={{
            fontFamily: "var(--font-sans)",
            fontWeight: 500,
            fontSize: "11px",
            textTransform: "uppercase",
            color: "var(--text-secondary)",
            letterSpacing: "0.05em",
            marginBottom: "4px",
          }}>
            {displayType === "Auto" ? "Driving history (optional)" : "Claims history (optional)"}
          </div>
          <div style={{
            fontFamily: "var(--font-serif)",
            fontStyle: "italic",
            fontSize: "12px",
            color: "var(--text-tertiary)",
            marginBottom: "12px",
          }}>
            {displayType === "Auto"
              ? "This helps compare your increase to drivers with similar records"
              : "This helps compare your increase to similar homeowners"}
          </div>
        </div>

        {displayType === "Auto" ? (
          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              gap: isMobile ? "12px" : "12px",
            }}
          >
            {/* At-fault claims */}
            <div style={{ flex: 1 }}>
              <div style={{
                fontFamily: "var(--font-sans)",
                fontSize: "11px",
                color: "var(--text-secondary)",
                marginBottom: "6px",
              }}>
                At-fault claims (last 6 yrs)
              </div>
              <div style={{ display: "flex", gap: "6px" }}>
                {COUNTS.map((val, i) => (
                  <CountPill
                    key={val}
                    label={COUNT_LABELS[i]}
                    selected={data.atFaultClaims === val}
                    onClick={() => onChange({
                      ...data,
                      atFaultClaims: data.atFaultClaims === val ? undefined : val,
                    })}
                  />
                ))}
              </div>
            </div>

            {/* Minor convictions */}
            <div style={{ flex: 1 }}>
              <div style={{
                fontFamily: "var(--font-sans)",
                fontSize: "11px",
                color: "var(--text-secondary)",
                marginBottom: "6px",
              }}>
                Minor convictions (last 3 yrs)
              </div>
              <div style={{ display: "flex", gap: "6px" }}>
                {COUNTS.map((val, i) => (
                  <CountPill
                    key={val}
                    label={COUNT_LABELS[i]}
                    selected={data.minorConvictions === val}
                    onClick={() => onChange({
                      ...data,
                      minorConvictions: data.minorConvictions === val ? undefined : val,
                    })}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div>
            <div style={{
              fontFamily: "var(--font-sans)",
              fontSize: "11px",
              color: "var(--text-secondary)",
              marginBottom: "6px",
            }}>
              Home claims (last 5 yrs)
            </div>
            <div style={{ display: "flex", gap: "6px" }}>
              {COUNTS.map((val, i) => (
                <CountPill
                  key={val}
                  label={COUNT_LABELS[i]}
                  selected={data.homeClaims === val}
                  onClick={() => onChange({
                    ...data,
                    homeClaims: data.homeClaims === val ? undefined : val,
                  })}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PostFormFields({
  data,
  onChange,
  postalCodeError,
  onPostalCodeBlur,
  isMobile = false,
  lockedPercentage,
  lockedProvider,
}: PostFormFieldsProps) {
  const [providerOpen, setProviderOpen] = useState(false);
  const [providerSearch, setProviderSearch] = useState("");
  const [otherProvider, setOtherProvider] = useState("");
  const [hoveredFace, setHoveredFace] = useState<number | null>(null);
  const providerRef = useRef<HTMLDivElement>(null);

  // Close provider dropdown on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (providerRef.current && !providerRef.current.contains(e.target as Node)) {
        setProviderOpen(false);
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const filteredProviders = useMemo(() => {
    if (!providerSearch) return PROVIDERS;
    const q = providerSearch.toLowerCase();
    return PROVIDERS.filter((p) => p.toLowerCase().includes(q));
  }, [providerSearch]);

  const sliderColor = pctToColor(lockedPercentage ?? data.percentageChange);
  const isPercentageLocked = lockedPercentage !== undefined;
  const isProviderLocked = lockedProvider !== undefined;

  // Card wrapper — on desktop: rounded background card, on mobile: flat with dividers
  const cardStyle: React.CSSProperties = isMobile
    ? { paddingBottom: "16px", borderBottom: "1px solid var(--border-default)" }
    : { background: "var(--bg-card-hover)", borderRadius: "var(--radius-lg)", padding: "20px" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Section 1 — "Your policy" card */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Postal code + insurance type */}
          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              gap: isMobile ? "14px" : "12px",
              alignItems: isMobile ? "stretch" : "flex-end",
            }}
          >
            {/* Postal code */}
            <div style={{ flex: isMobile ? undefined : "0 0 50%" }}>
              <label style={labelStyle}>Postal code</label>
              <input
                style={{
                  ...inputStyle,
                  width: "100%",
                  borderColor: postalCodeError ? "var(--sentiment-5-text)" : "var(--border-input)",
                }}
                type="text"
                maxLength={7}
                placeholder="e.g. M5V"
                value={data.postalCode}
                onChange={(e) => onChange({ ...data, postalCode: e.target.value.toUpperCase() })}
                onBlur={onPostalCodeBlur}
                aria-invalid={!!postalCodeError}
                aria-describedby={postalCodeError ? "postal-code-error" : undefined}
              />
              {postalCodeError && (
                <div id="postal-code-error" role="alert" style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--sentiment-5-text)", marginTop: "4px" }}>
                  {postalCodeError}
                </div>
              )}
            </div>

            {/* Insurance type pills */}
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Type</label>
              <div role="radiogroup" aria-label="Insurance type" style={{ display: "flex", gap: "8px" }}>
                {(["Auto", "Home"] as const).map((type) => (
                  <Pill
                    key={type}
                    label={type}
                    selected={data.insuranceType === type}
                    onClick={() => onChange({
                      ...data,
                      insuranceType: type,
                      // Clear claims from the other type
                      atFaultClaims: type === "Auto" ? data.atFaultClaims : undefined,
                      minorConvictions: type === "Auto" ? data.minorConvictions : undefined,
                      homeClaims: type === "Home" ? data.homeClaims : undefined,
                    })}
                    style={{ minWidth: "60px" }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Provider dropdown */}
          <div ref={providerRef}>
            <label style={labelStyle}>Provider</label>
            {isProviderLocked ? (
              <div
                style={{
                  ...inputStyle,
                  width: "100%",
                  background: "var(--bg-muted)",
                  color: "var(--text-secondary)",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
                  <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="var(--accent-verified-fill)" />
                  <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{lockedProvider}</span>
                <span style={{ fontSize: "11px", color: "var(--text-tertiary)", marginLeft: "auto" }}>From your letter</span>
              </div>
            ) : (
              <div style={{ position: "relative" }}>
                <div style={{ position: "relative" }}>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
                  >
                    <circle cx="7" cy="7" r="5" stroke="var(--text-tertiary)" strokeWidth="1.2" />
                    <line x1="10.5" y1="10.5" x2="13" y2="13" stroke="var(--text-tertiary)" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                  <input
                    style={{ ...inputStyle, width: "100%", paddingLeft: "36px" }}
                    type="text"
                    placeholder="Search insurers..."
                    value={data.provider === "Other" ? otherProvider || providerSearch : providerOpen ? providerSearch : data.provider}
                    onFocus={() => {
                      setProviderOpen(true);
                      setProviderSearch("");
                    }}
                    onChange={(e) => {
                      setProviderSearch(e.target.value);
                      setProviderOpen(true);
                    }}
                    aria-label="Search insurance providers"
                  />
                </div>
                {providerOpen && (
                  <div
                    role="listbox"
                    aria-label="Insurance providers"
                    style={{
                      position: "absolute",
                      top: "100%",
                      left: 0,
                      right: 0,
                      maxHeight: "160px",
                      overflowY: "auto",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-default)",
                      borderRadius: "var(--radius-md)",
                      marginTop: "4px",
                      zIndex: 50,
                      boxShadow: "var(--shadow-md)",
                    }}
                  >
                    {filteredProviders.map((p) => (
                      <div
                        key={p}
                        role="option"
                        aria-selected={data.provider === p}
                        onClick={() => {
                          onChange({ ...data, provider: p });
                          setProviderOpen(false);
                          setProviderSearch("");
                          if (p === "Other") setOtherProvider("");
                        }}
                        style={{
                          height: "40px",
                          display: "flex",
                          alignItems: "center",
                          padding: "0 16px",
                          cursor: "pointer",
                          fontFamily: "var(--font-sans)",
                          fontSize: "14px",
                          color: "var(--text-primary)",
                          background: data.provider === p ? "rgba(0,0,0,0.04)" : "transparent",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.04)")}
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = data.provider === p ? "rgba(0,0,0,0.04)" : "transparent")
                        }
                      >
                        {p}
                      </div>
                    ))}
                    {filteredProviders.length === 0 && (
                      <div style={{ height: "40px", display: "flex", alignItems: "center", padding: "0 16px", fontSize: "13px", color: "var(--text-tertiary)" }}>
                        No results
                      </div>
                    )}
                  </div>
                )}
                {data.provider === "Other" && !providerOpen && (
                  <input
                    style={{ ...inputStyle, width: "100%", marginTop: "8px" }}
                    type="text"
                    placeholder="Enter your insurer name"
                    value={otherProvider}
                    onChange={(e) => setOtherProvider(e.target.value)}
                  />
                )}
              </div>
            )}
          </div>

          {/* Claims history — conditional on insurance type */}
          <ClaimsHistorySection
            insuranceType={data.insuranceType}
            data={data}
            onChange={onChange}
            isMobile={isMobile}
          />
        </div>
      </div>

      {/* Section 2 — "Your reaction" card */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {/* Percentage slider */}
          <div>
            <label style={labelStyle}>Percentage increase</label>
            <div style={{ textAlign: "center", marginBottom: "4px" }}>
              <span
                style={{
                  fontFamily: "var(--font-serif)",
                  fontStyle: "italic",
                  fontSize: "28px",
                  color: sliderColor,
                  lineHeight: 1,
                }}
              >
                +{isPercentageLocked ? lockedPercentage : data.percentageChange}%
              </span>
            </div>
            {isPercentageLocked ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="var(--accent-verified-fill)" />
                  <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--text-secondary)" }}>
                  From your letter
                </span>
              </div>
            ) : (
              <div style={{ position: "relative", padding: "0 2px" }}>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={1}
                  value={data.percentageChange}
                  onChange={(e) => onChange({ ...data, percentageChange: parseInt(e.target.value) })}
                  aria-label="Percentage increase"
                  className="post-slider"
                  style={{
                    width: "100%",
                    WebkitAppearance: "none",
                    appearance: "none",
                    height: "3px",
                    background: `linear-gradient(to right, var(--accent-primary) ${(data.percentageChange / 50) * 100}%, var(--border-input) ${(data.percentageChange / 50) * 100}%)`,
                    borderRadius: "2px",
                    outline: "none",
                    cursor: "pointer",
                  }}
                />
                <style>{`
                  .post-slider::-webkit-slider-thumb {
                    -webkit-appearance: none;
                    appearance: none;
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    background: #fff;
                    border: 1px solid rgba(0,0,0,0.15);
                    box-shadow: 0 1px 4px rgba(0,0,0,0.12);
                    cursor: pointer;
                  }
                  .post-slider::-moz-range-thumb {
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    background: #fff;
                    border: 1px solid rgba(0,0,0,0.15);
                    box-shadow: 0 1px 4px rgba(0,0,0,0.12);
                    cursor: pointer;
                  }
                `}</style>
                <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--font-sans)", fontSize: "11px", color: "var(--text-tertiary)", marginTop: "4px" }}>
                  <span>0%</span>
                  <span>50%+</span>
                </div>
              </div>
            )}
          </div>

          {/* Sentiment faces */}
          <div>
            <label style={labelStyle}>How do you feel about it?</label>
            <div role="radiogroup" aria-label="Sentiment" style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              {([1, 2, 3, 4, 5] as const).map((level) => {
                const selected = data.sentiment === level;
                const isHovered = hoveredFace === level;
                const color = SENTIMENT_COLORS[level];
                const strokeColor = selected ? color : "rgba(0,0,0,0.1)";
                const fillColor = selected ? color : "none";
                const fillOpacity = selected ? 0.15 : 0;
                const size = selected ? 44 : 40;
                const hoverScale = isHovered && !selected ? 1.08 : 1;

                return (
                  <div
                    key={level}
                    role="radio"
                    aria-checked={selected}
                    aria-label={SENTIMENT_LABELS[level - 1]}
                    tabIndex={0}
                    style={{ textAlign: "center", cursor: "pointer", minWidth: "44px" }}
                    onClick={() => onChange({ ...data, sentiment: level })}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange({ ...data, sentiment: level }); } }}
                    onMouseEnter={() => setHoveredFace(level)}
                    onMouseLeave={() => setHoveredFace(null)}
                  >
                    <svg
                      width={size}
                      height={size}
                      viewBox="0 0 19 19"
                      style={{
                        display: "block",
                        margin: "0 auto",
                        transform: `scale(${hoverScale})`,
                        transition: "transform var(--transition-fast), width var(--transition-fast), height var(--transition-fast)",
                      }}
                    >
                      <circle
                        cx="9.5"
                        cy="9.5"
                        r="8"
                        fill={fillColor}
                        fillOpacity={fillOpacity}
                        stroke={strokeColor}
                        strokeWidth={selected ? "1.5" : "1"}
                      />
                      <circle cx="7" cy="8.5" r="1" fill={strokeColor} />
                      <circle cx="12" cy="8.5" r="1" fill={strokeColor} />
                      <path
                        d={MOUTH_PATHS[level]}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="1.2"
                        strokeLinecap="round"
                      />
                    </svg>
                    {/* Selected face label — uses text-safe sentiment color */}
                    {selected && (
                      <div
                        style={{
                          fontFamily: "var(--font-sans)",
                          fontSize: "11px",
                          color: SENTIMENT_TEXT_COLORS[level],
                          marginTop: "4px",
                        }}
                      >
                        {SENTIMENT_LABELS[level - 1]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action pills */}
          <div>
            <label style={labelStyle}>What are you doing about it?</label>
            <div role="radiogroup" aria-label="Action taken" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {(["Staying", "Considering switching", "Actively shopping", "Already switched"] as const).map((action) => (
                <Pill
                  key={action}
                  label={action === "Staying" ? "Staying put" : action}
                  selected={data.action === action}
                  onClick={() => onChange({ ...data, action })}
                  style={{ height: "32px", fontSize: "13px", padding: "0 14px" }}
                />
              ))}
            </div>
          </div>

          {/* Comment textarea */}
          <div>
            <label style={labelStyle}>Your take (optional)</label>
            <div style={{ position: "relative" }}>
              <textarea
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  fontWeight: data.comment ? 400 : 300,
                  fontStyle: data.comment ? "normal" : "italic",
                  color: "var(--text-primary)",
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-input)",
                  borderRadius: "var(--radius-md)",
                  padding: "12px 16px",
                  outline: "none",
                  width: "100%",
                  boxSizing: "border-box",
                  resize: "none",
                  lineHeight: 1.5,
                }}
                rows={3}
                maxLength={280}
                placeholder="280 characters — say what you're thinking"
                value={data.comment}
                onChange={(e) => onChange({ ...data, comment: e.target.value })}
                aria-label="Your comment"
              />
              <div
                style={{
                  position: "absolute",
                  bottom: "10px",
                  right: "14px",
                  fontFamily: "var(--font-sans)",
                  fontSize: "11px",
                  color: data.comment.length > 250 ? "var(--sentiment-5-text)" : "var(--text-tertiary)",
                  transition: "color var(--transition-fast)",
                }}
              >
                {data.comment.length}/280
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
