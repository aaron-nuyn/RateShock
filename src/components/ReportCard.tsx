"use client";

import { useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import type { Pin } from "@/data/pins";
import { useReportData, type ProvinceData, type ProviderData } from "@/hooks/useReportData";
import { latLngToPosition } from "@/utils/geoProjection";

// ─── Animation helpers ───────────────────────────────────────────────

function useReducedMotion(): boolean {
  const [rm, setRm] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setRm(mq.matches);
    const h = (e: MediaQueryListEvent) => setRm(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return rm;
}

/** Fires once when element enters viewport */
function useInView(threshold = 0.15): [React.RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setInView(true); obs.disconnect(); } },
      { threshold },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return [ref, inView];
}

/** Animated counter: 0 → target over duration (ms) with ease-out cubic */
function useCountUp(target: number, duration: number, trigger: boolean, reducedMotion: boolean): number {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!trigger) { setVal(0); return; }
    if (reducedMotion) { setVal(target); return; }
    const start = performance.now();
    let raf: number;
    function tick() {
      const t = Math.min((performance.now() - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, trigger, reducedMotion]);
  return val;
}

/** Returns sentiment level 1–5 for a given percentage */
function sentimentFor(pct: number): number {
  if (pct < 8) return 1;
  if (pct < 15) return 2;
  if (pct < 25) return 3;
  if (pct < 35) return 4;
  return 5;
}

const SENT_TEXT: Record<number, string> = {
  1: "var(--sentiment-1-text)", 2: "var(--sentiment-2-text)", 3: "var(--sentiment-3-text)",
  4: "var(--sentiment-4-text)", 5: "var(--sentiment-5-text)",
};
const SENT_FILL: Record<number, string> = {
  1: "var(--sentiment-1-fill)", 2: "var(--sentiment-2-fill)", 3: "var(--sentiment-3-fill)",
  4: "var(--sentiment-4-fill)", 5: "var(--sentiment-5-fill)",
};

/** Wrapper that fades + slides in on scroll */
function FadeSection({
  children,
  reducedMotion,
  style,
}: {
  children: ReactNode;
  reducedMotion: boolean;
  style?: React.CSSProperties;
}) {
  const [ref, inView] = useInView(0.15);
  return (
    <div
      ref={ref}
      style={{
        opacity: reducedMotion || inView ? 1 : 0,
        transform: reducedMotion || inView ? "translateY(0)" : "translateY(20px)",
        transition: reducedMotion ? "none" : "opacity 500ms ease-out, transform 500ms ease-out",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

// ─── Section 1: Hero ─────────────────────────────────────────────────

function HeroSection({
  nationalMedian,
  totalPosts,
  isMobile,
  isTablet,
  reducedMotion,
}: {
  nationalMedian: number;
  totalPosts: number;
  isMobile: boolean;
  isTablet: boolean;
  reducedMotion: boolean;
}) {
  const [ref, inView] = useInView(0.15);
  const animatedNum = useCountUp(nationalMedian, 1000, inView, reducedMotion);
  const currentSentiment = sentimentFor(animatedNum);
  const finalSentiment = sentimentFor(nationalMedian);

  const statSize = isMobile ? "56px" : isTablet ? "72px" : "88px";

  if (isMobile) {
    return (
      <div ref={ref} style={{ padding: "60px 20px 0" }}>
        <div style={{
          fontFamily: "var(--font-sans)", fontSize: "11px", textTransform: "uppercase",
          color: "var(--text-tertiary)", letterSpacing: "0.08em",
        }}>
          2026 Report
        </div>
        <h2 style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "26px",
          fontWeight: 500, color: "var(--text-primary)", lineHeight: 1.15, margin: "8px 0 0",
        }}>
          How Canada&apos;s insurance renewals really look
        </h2>
        <p style={{
          fontFamily: "var(--font-serif)", fontSize: "15px", color: "var(--text-secondary)",
          margin: "10px 0 0", lineHeight: 1.4,
        }}>
          Based on {totalPosts.toLocaleString()} submissions across every province and territory.
        </p>
        <div style={{ textAlign: "center", marginTop: "24px" }}>
          <div style={{
            fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: statSize,
            fontWeight: 500, color: reducedMotion ? SENT_TEXT[finalSentiment] : SENT_TEXT[currentSentiment],
            lineHeight: 1,
          }}>
            +{animatedNum}%
          </div>
          <div style={{
            fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--text-secondary)",
            marginTop: "4px",
          }}>
            national median increase
          </div>
        </div>
        <div style={{
          height: "1px", background: "var(--border-decorative)", margin: "32px 0",
        }} />
      </div>
    );
  }

  // Desktop / tablet
  const maxW = isTablet ? 740 : 900;
  const hPad = isTablet ? 32 : 48;

  return (
    <div ref={ref} style={{
      maxWidth: `${maxW}px`, margin: "0 auto", padding: `80px ${hPad}px 0`,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "32px" }}>
        {/* Left column */}
        <div style={{ flex: "0 0 55%" }}>
          <div style={{
            fontFamily: "var(--font-sans)", fontSize: "11px", textTransform: "uppercase",
            color: "var(--text-tertiary)", letterSpacing: "0.08em",
          }}>
            2026 Report
          </div>
          <h2 style={{
            fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "38px",
            fontWeight: 500, color: "var(--text-primary)", lineHeight: 1.15, margin: "8px 0 0",
          }}>
            How Canada&apos;s insurance renewals really look
          </h2>
          <p style={{
            fontFamily: "var(--font-serif)", fontSize: "16px", color: "var(--text-secondary)",
            margin: "12px 0 0", lineHeight: 1.5,
          }}>
            Based on {totalPosts.toLocaleString()} submissions across every province and territory.
          </p>
        </div>
        {/* Right column — hero stat */}
        <div style={{ flex: "0 0 45%", textAlign: "right" }}>
          <div style={{
            fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: statSize,
            fontWeight: 500, color: reducedMotion ? SENT_TEXT[finalSentiment] : SENT_TEXT[currentSentiment],
            lineHeight: 1,
          }}>
            +{animatedNum}%
          </div>
          <div style={{
            fontFamily: "var(--font-serif)", fontSize: "15px", color: "var(--text-secondary)",
            marginTop: "6px",
          }}>
            national median increase
          </div>
        </div>
      </div>
      <div style={{
        height: "1px", background: "var(--border-decorative)", margin: "48px 0",
      }} />
    </div>
  );
}

// ─── Section 2: Province Rankings ────────────────────────────────────

function ProvBar({ value, max }: { value: number; max: number }) {
  const [ref, inView] = useInView(0.1);
  const pct = Math.min((value / max) * 100, 100);
  const sent = sentimentFor(value);
  return (
    <div ref={ref} style={{
      width: "100%", height: "4px", borderRadius: "2px",
      background: "var(--bg-surface-muted)", overflow: "hidden", marginTop: "12px",
    }}>
      <div style={{
        width: inView ? `${pct}%` : "0%", height: "100%", borderRadius: "2px",
        background: SENT_FILL[sent],
        transition: "width 600ms ease-out",
      }} />
    </div>
  );
}

function ProvinceCardDesktop({
  prov,
  rank,
  maxMedian,
  isTop3,
  onViewOnMap,
  reducedMotion,
  delay,
}: {
  prov: ProvinceData;
  rank: number;
  maxMedian: number;
  isTop3: boolean;
  onViewOnMap: (centroid: [number, number]) => void;
  reducedMotion: boolean;
  delay: number;
}) {
  const [ref, inView] = useInView(0.1);
  const sent = sentimentFor(prov.median);

  return (
    <div
      ref={ref}
      style={{
        background: "var(--bg-surface)",
        borderRadius: "var(--radius-lg)",
        padding: "24px",
        boxShadow: "var(--shadow-sm)",
        position: "relative",
        borderLeft: isTop3 ? `3px solid ${SENT_FILL[sent]}` : "none",
        gridColumn: isTop3 ? "1 / -1" : undefined,
        opacity: reducedMotion || inView ? 1 : 0,
        transform: reducedMotion || inView ? "translateY(0)" : "translateY(20px)",
        transition: reducedMotion ? "none" : `opacity 500ms ease-out ${delay}ms, transform 500ms ease-out ${delay}ms`,
      }}
    >
      {/* Rank */}
      <div style={{
        fontFamily: "var(--font-sans)", fontSize: "11px", textTransform: "uppercase",
        color: "var(--text-tertiary)", letterSpacing: "0.08em",
      }}>
        #{rank}
      </div>
      {/* Province name + percentage */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "4px" }}>
        <div style={{
          fontFamily: "var(--font-serif)", fontSize: "20px", fontWeight: 500, color: "var(--text-primary)",
        }}>
          {prov.name}
        </div>
        <div style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "28px",
          color: SENT_TEXT[sent],
        }}>
          +{prov.median}%
        </div>
      </div>
      {/* Meta line */}
      <div style={{
        fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--text-tertiary)",
        marginTop: "2px",
      }}>
        <span style={{ color: prov.isPublic ? "var(--accent-verified)" : undefined }}>
          {prov.isPublic ? "Public" : "Private"}
        </span>
        {" · "}{prov.postCount} posts{" · "}{prov.shoppingPercent}% shopping
      </div>
      {/* Bar */}
      <ProvBar value={prov.median} max={maxMedian} />
      {/* Details — always visible on desktop */}
      <div style={{ marginTop: "14px" }}>
        <div style={{ fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--text-secondary)" }}>
          Top provider: <span style={{ fontWeight: 500 }}>{prov.topProvider.name}</span>{" "}
          <span style={{ color: SENT_TEXT[sentimentFor(prov.topProvider.median)] }}>
            (+{prov.topProvider.median}%)
          </span>
        </div>
        {prov.cleanRecordMedian !== null && (
          <div style={{
            fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--text-secondary)",
            marginTop: "2px",
          }}>
            Clean record: <span style={{ color: "var(--accent-verified)" }}>+{prov.cleanRecordMedian}%</span>
          </div>
        )}
        <div style={{
          height: "1px", background: "var(--border-decorative)", margin: "10px 0",
        }} />
        <button
          onClick={() => onViewOnMap(prov.centroid)}
          style={{
            fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--accent-primary-text)",
            background: "none", border: "none", padding: 0, cursor: "pointer",
          }}
        >
          View on map →
        </button>
      </div>
    </div>
  );
}

function ProvinceCardMobile({
  prov,
  rank,
  maxMedian,
  isTop3,
  isExpanded,
  onToggle,
  onViewOnMap,
  reducedMotion,
  delay,
}: {
  prov: ProvinceData;
  rank: number;
  maxMedian: number;
  isTop3: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  onViewOnMap: (centroid: [number, number]) => void;
  reducedMotion: boolean;
  delay: number;
}) {
  const [ref, inView] = useInView(0.1);
  const sent = sentimentFor(prov.median);

  return (
    <div
      ref={ref}
      style={{
        background: "var(--bg-surface)",
        borderRadius: "var(--radius-md)",
        padding: "16px",
        boxShadow: "var(--shadow-sm)",
        borderLeft: isTop3 ? `3px solid ${SENT_FILL[sent]}` : "none",
        opacity: reducedMotion || inView ? 1 : 0,
        transform: reducedMotion || inView ? "translateY(0)" : "translateY(16px)",
        transition: reducedMotion ? "none" : `opacity 400ms ease-out ${delay}ms, transform 400ms ease-out ${delay}ms`,
        cursor: "pointer",
      }}
      onClick={onToggle}
    >
      {/* Top row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: "8px", minWidth: 0 }}>
          <span style={{
            fontFamily: "var(--font-sans)", fontSize: "11px", color: "var(--text-tertiary)",
            flexShrink: 0,
          }}>
            #{rank}
          </span>
          <span style={{
            fontFamily: "var(--font-serif)", fontSize: "16px", fontWeight: 500,
            color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {prov.name}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          <span style={{
            fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "20px",
            color: SENT_TEXT[sent],
          }}>
            +{prov.median}%
          </span>
          {/* Chevron */}
          <span style={{
            fontSize: "12px", color: "var(--text-tertiary)",
            transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
            transition: "transform 200ms ease",
            display: "inline-block",
          }}>
            ▸
          </span>
        </div>
      </div>
      {/* Meta */}
      <div style={{
        fontFamily: "var(--font-serif)", fontSize: "12px", color: "var(--text-tertiary)",
        marginTop: "4px",
      }}>
        <span style={{ color: prov.isPublic ? "var(--accent-verified)" : undefined }}>
          {prov.isPublic ? "Public" : "Private"}
        </span>
        {" · "}{prov.postCount} posts
      </div>
      {/* Bar */}
      <div style={{
        width: "100%", height: "3px", borderRadius: "2px",
        background: "var(--bg-surface-muted)", overflow: "hidden", marginTop: "10px",
      }}>
        <div style={{
          width: `${Math.min((prov.median / maxMedian) * 100, 100)}%`,
          height: "100%", borderRadius: "2px", background: SENT_FILL[sent],
        }} />
      </div>
      {/* Accordion detail */}
      <div style={{
        maxHeight: isExpanded ? "200px" : "0",
        overflow: "hidden",
        transition: reducedMotion ? "none" : "max-height 250ms ease-out",
      }}>
        <div style={{ paddingTop: "12px" }}>
          <div style={{ fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--text-secondary)" }}>
            Top provider: <span style={{ fontWeight: 500 }}>{prov.topProvider.name}</span>{" "}
            <span style={{ color: SENT_TEXT[sentimentFor(prov.topProvider.median)] }}>
              (+{prov.topProvider.median}%)
            </span>
          </div>
          {prov.cleanRecordMedian !== null && (
            <div style={{
              fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--text-secondary)",
              marginTop: "2px",
            }}>
              Clean record: <span style={{ color: "var(--accent-verified)" }}>+{prov.cleanRecordMedian}%</span>
            </div>
          )}
          <div style={{
            fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--text-secondary)",
            marginTop: "2px",
          }}>
            {prov.shoppingPercent}% actively shopping
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); onViewOnMap(prov.centroid); }}
            style={{
              fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--accent-primary-text)",
              background: "none", border: "none", padding: 0, cursor: "pointer", marginTop: "8px",
            }}
          >
            View on map →
          </button>
        </div>
      </div>
    </div>
  );
}

function ProvinceRankings({
  provinces,
  isMobile,
  isTablet,
  onViewOnMap,
  reducedMotion,
}: {
  provinces: ProvinceData[];
  isMobile: boolean;
  isTablet: boolean;
  onViewOnMap: (centroid: [number, number]) => void;
  reducedMotion: boolean;
}) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const maxMedian = provinces.length > 0 ? provinces[0].median : 1;
  const maxW = isTablet ? 740 : 900;
  const hPad = isMobile ? 20 : isTablet ? 32 : 48;

  return (
    <div style={{ maxWidth: isMobile ? "100%" : `${maxW}px`, margin: "0 auto", padding: `0 ${hPad}px` }}>
      <FadeSection reducedMotion={reducedMotion}>
        <h3 style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic",
          fontSize: isMobile ? "20px" : "24px", color: "var(--text-primary)",
          margin: 0,
        }}>
          Province by province
        </h3>
        <p style={{
          fontFamily: "var(--font-serif)", fontSize: isMobile ? "14px" : "15px",
          color: "var(--text-secondary)", margin: `4px 0 ${isMobile ? 20 : 24}px`,
        }}>
          Ranked from highest to lowest median increase.
        </p>
      </FadeSection>

      {isMobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {provinces.map((prov, i) => (
            <ProvinceCardMobile
              key={prov.code}
              prov={prov}
              rank={i + 1}
              maxMedian={maxMedian}
              isTop3={i < 3}
              isExpanded={expandedIdx === i}
              onToggle={() => setExpandedIdx(expandedIdx === i ? null : i)}
              onViewOnMap={onViewOnMap}
              reducedMotion={reducedMotion}
              delay={i * 60}
            />
          ))}
        </div>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: isTablet ? "1fr 1fr" : "1fr 1fr",
          gap: "12px",
        }}>
          {provinces.map((prov, i) => (
            <ProvinceCardDesktop
              key={prov.code}
              prov={prov}
              rank={i + 1}
              maxMedian={maxMedian}
              isTop3={!isTablet && i < 3}
              onViewOnMap={onViewOnMap}
              reducedMotion={reducedMotion}
              delay={Math.floor(i / 2) * 80}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Section 3: Provider Breakdown ───────────────────────────────────

function ProviderBarDesktop({
  prov,
  maxMedian,
  reducedMotion,
  delay,
}: {
  prov: ProviderData;
  maxMedian: number;
  reducedMotion: boolean;
  delay: number;
}) {
  const [ref, inView] = useInView(0.1);
  const pct = Math.min((prov.nationalMedian / maxMedian) * 100, 100);
  const sent = sentimentFor(prov.nationalMedian);

  return (
    <div ref={ref} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        {/* Provider name */}
        <div style={{
          width: "130px", flexShrink: 0,
          fontFamily: "var(--font-serif)", fontSize: "15px", fontWeight: 500,
          color: "var(--text-primary)",
        }}>
          {prov.name}
        </div>
        {/* Bar */}
        <div style={{
          flex: 1, height: "24px", borderRadius: "var(--radius-sm)",
          background: "var(--bg-surface-muted)", overflow: "hidden",
        }}>
          <div style={{
            width: reducedMotion || inView ? `${pct}%` : "0%",
            height: "100%", borderRadius: "var(--radius-sm)",
            background: SENT_FILL[sent],
            transition: reducedMotion ? "none" : `width 600ms ease-out ${delay}ms`,
          }} />
        </div>
        {/* Percentage */}
        <div style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "16px",
          color: SENT_TEXT[sent], flexShrink: 0, width: "50px", textAlign: "right",
        }}>
          +{prov.nationalMedian}%
        </div>
      </div>
      {/* Geographic spread */}
      <div style={{
        fontFamily: "var(--font-serif)", fontSize: "11px", color: "var(--text-tertiary)",
        paddingLeft: "142px",
      }}>
        Worst: <span style={{ color: "var(--sentiment-5-text)" }}>{prov.worstArea.name} (+{prov.worstArea.median}%)</span>
        {" · "}Best: <span style={{ color: "var(--sentiment-1-text)" }}>{prov.bestArea.name} (+{prov.bestArea.median}%)</span>
      </div>
    </div>
  );
}

function ProviderCardMobile({
  prov,
  maxMedian,
  reducedMotion,
  delay,
}: {
  prov: ProviderData;
  maxMedian: number;
  reducedMotion: boolean;
  delay: number;
}) {
  const [ref, inView] = useInView(0.1);
  const sent = sentimentFor(prov.nationalMedian);
  const pct = Math.min((prov.nationalMedian / maxMedian) * 100, 100);

  return (
    <div
      ref={ref}
      style={{
        background: "var(--bg-surface)", borderRadius: "var(--radius-md)",
        padding: "14px", boxShadow: "var(--shadow-sm)",
        opacity: reducedMotion || inView ? 1 : 0,
        transform: reducedMotion || inView ? "translateY(0)" : "translateY(16px)",
        transition: reducedMotion ? "none" : `opacity 400ms ease-out ${delay}ms, transform 400ms ease-out ${delay}ms`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{
          fontFamily: "var(--font-serif)", fontSize: "15px", fontWeight: 500, color: "var(--text-primary)",
        }}>
          {prov.name}
        </span>
        <span style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "18px", color: SENT_TEXT[sent],
        }}>
          +{prov.nationalMedian}%
        </span>
      </div>
      {/* Bar */}
      <div style={{
        width: "100%", height: "4px", borderRadius: "2px",
        background: "var(--bg-surface-muted)", overflow: "hidden", marginTop: "10px",
      }}>
        <div style={{ width: `${pct}%`, height: "100%", borderRadius: "2px", background: SENT_FILL[sent] }} />
      </div>
      <div style={{
        fontFamily: "var(--font-serif)", fontSize: "11px", color: "var(--text-tertiary)", marginTop: "8px",
      }}>
        Worst: <span style={{ color: "var(--sentiment-5-text)" }}>{prov.worstArea.name} (+{prov.worstArea.median}%)</span>
        {" · "}Best: <span style={{ color: "var(--sentiment-1-text)" }}>{prov.bestArea.name} (+{prov.bestArea.median}%)</span>
      </div>
    </div>
  );
}

function ProviderBreakdown({
  providers,
  isMobile,
  isTablet,
  reducedMotion,
}: {
  providers: ProviderData[];
  isMobile: boolean;
  isTablet: boolean;
  reducedMotion: boolean;
}) {
  const maxMedian = providers.length > 0 ? providers[0].nationalMedian : 1;
  const maxW = isTablet ? 740 : 900;
  const hPad = isMobile ? 20 : isTablet ? 32 : 48;

  return (
    <div style={{ maxWidth: isMobile ? "100%" : `${maxW}px`, margin: "0 auto", padding: `0 ${hPad}px` }}>
      <FadeSection reducedMotion={reducedMotion}>
        <div style={{
          height: "1px", background: "var(--border-decorative)",
          margin: `${isMobile ? 32 : 40}px 0`,
        }} />
        <h3 style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic",
          fontSize: isMobile ? "20px" : "24px", color: "var(--text-primary)", margin: 0,
        }}>
          The provider picture
        </h3>
        <p style={{
          fontFamily: "var(--font-serif)", fontSize: isMobile ? "14px" : "15px",
          color: "var(--text-secondary)", margin: `4px 0 ${isMobile ? 20 : 24}px`,
        }}>
          How the major insurers compare nationally.
        </p>
      </FadeSection>

      {isMobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {providers.map((prov, i) => (
            <ProviderCardMobile
              key={prov.name}
              prov={prov}
              maxMedian={maxMedian}
              reducedMotion={reducedMotion}
              delay={i * 60}
            />
          ))}
        </div>
      ) : (
        <div style={{
          background: "var(--bg-surface)", borderRadius: "var(--radius-lg)",
          padding: isTablet ? "24px" : "32px", boxShadow: "var(--shadow-sm)",
          display: "flex", flexDirection: "column", gap: "20px",
        }}>
          {providers.map((prov, i) => (
            <ProviderBarDesktop
              key={prov.name}
              prov={prov}
              maxMedian={maxMedian}
              reducedMotion={reducedMotion}
              delay={i * 100}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Section 4: Clean Record Spotlight ───────────────────────────────

function CleanRecordSection({
  cleanMedian,
  claimsMedian,
  isMobile,
  isTablet,
  reducedMotion,
}: {
  cleanMedian: number;
  claimsMedian: number;
  isMobile: boolean;
  isTablet: boolean;
  reducedMotion: boolean;
}) {
  const [ref, inView] = useInView(0.15);
  const animClean = useCountUp(cleanMedian, 800, inView, reducedMotion);
  const animClaims = useCountUp(claimsMedian, 800, inView, reducedMotion);
  const [toastVisible, setToastVisible] = useState(false);

  const maxW = isTablet ? 740 : 900;
  const hPad = isMobile ? 20 : isTablet ? 32 : 48;
  const statSize = isMobile ? "48px" : isTablet ? "52px" : "64px";

  const handleShare = useCallback(async () => {
    const url = `${window.location.origin}${window.location.pathname}#clean-record`;
    if (isMobile && navigator.share) {
      try {
        await navigator.share({ title: "RateShock — Clean Record Reality", url });
        return;
      } catch { /* user cancelled */ }
    }
    await navigator.clipboard.writeText(url);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2000);
  }, [isMobile]);

  return (
    <div style={{ maxWidth: isMobile ? "100%" : `${maxW}px`, margin: "0 auto", padding: `0 ${hPad}px` }}>
      <FadeSection reducedMotion={reducedMotion}>
        <div style={{
          height: "1px", background: "var(--border-decorative)",
          margin: `${isMobile ? 32 : 40}px 0`,
        }} />
        <h3 style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic",
          fontSize: isMobile ? "20px" : "24px", color: "var(--text-primary)", margin: 0,
        }}>
          The clean record reality
        </h3>
        <p style={{
          fontFamily: "var(--font-serif)", fontSize: isMobile ? "14px" : "15px",
          color: "var(--text-secondary)", margin: `4px 0 ${isMobile ? 20 : 24}px`,
        }}>
          What happens when you have no claims and no convictions.
        </p>
      </FadeSection>

      <div
        ref={ref}
        id="clean-record"
        style={{
          background: "var(--bg-surface)", borderRadius: "var(--radius-lg)",
          padding: isMobile ? "24px" : "40px",
          boxShadow: "var(--shadow-md)",
          position: "relative",
        }}
      >
        {/* Share button */}
        <button
          onClick={handleShare}
          aria-label="Share this stat"
          style={{
            position: "absolute", top: isMobile ? "12px" : "16px", right: isMobile ? "12px" : "16px",
            background: "none", border: "none", cursor: "pointer", padding: "4px",
            color: "var(--text-tertiary)",
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M4 10C5.1 10 6 9.1 6 8C6 6.9 5.1 6 4 6C2.9 6 2 6.9 2 8C2 9.1 2.9 10 4 10Z" stroke="currentColor" strokeWidth="1.2" />
            <path d="M12 6C13.1 6 14 5.1 14 4C14 2.9 13.1 2 12 2C10.9 2 10 2.9 10 4C10 5.1 10.9 6 12 6Z" stroke="currentColor" strokeWidth="1.2" />
            <path d="M12 14C13.1 14 14 13.1 14 12C14 10.9 13.1 10 12 10C10.9 10 10 10.9 10 12C10 13.1 10.9 14 12 14Z" stroke="currentColor" strokeWidth="1.2" />
            <path d="M5.7 9L10.3 11M10.3 5L5.7 7" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>

        {/* Stat blocks */}
        {isMobile ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
            <div style={{ textAlign: "center" }}>
              <div style={{
                fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: statSize,
                fontWeight: 500, color: "var(--sentiment-1-text)", lineHeight: 1,
              }}>
                +{animClean}%
              </div>
              <div style={{
                fontFamily: "var(--font-serif)", fontSize: "15px", color: "var(--text-secondary)",
                marginTop: "4px",
              }}>
                clean record drivers
              </div>
            </div>
            <div style={{
              height: "1px", width: "60%", background: "var(--border-decorative)", margin: "16px 0",
            }} />
            <div style={{ textAlign: "center" }}>
              <div style={{
                fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: statSize,
                fontWeight: 500, color: "var(--sentiment-4-text)", lineHeight: 1,
              }}>
                +{animClaims}%
              </div>
              <div style={{
                fontFamily: "var(--font-serif)", fontSize: "15px", color: "var(--text-secondary)",
                marginTop: "4px",
              }}>
                drivers with claims
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{
                fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: statSize,
                fontWeight: 500, color: "var(--sentiment-1-text)", lineHeight: 1,
              }}>
                +{animClean}%
              </div>
              <div style={{
                fontFamily: "var(--font-serif)", fontSize: "15px", color: "var(--text-secondary)",
                marginTop: "6px",
              }}>
                clean record drivers
              </div>
            </div>
            {/* Vertical divider */}
            <div style={{
              width: "1px", height: "80px", background: "var(--border-decorative)", flexShrink: 0,
            }} />
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{
                fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: statSize,
                fontWeight: 500, color: "var(--sentiment-4-text)", lineHeight: 1,
              }}>
                +{animClaims}%
              </div>
              <div style={{
                fontFamily: "var(--font-serif)", fontSize: "15px", color: "var(--text-secondary)",
                marginTop: "6px",
              }}>
                drivers with claims
              </div>
            </div>
          </div>
        )}

        {/* Editorial line */}
        <div style={{
          height: "1px", background: "var(--border-decorative)",
          margin: isMobile ? "20px 0 16px" : "28px 0 20px",
        }} />
        <p style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic",
          fontSize: isMobile ? "15px" : "17px", color: "var(--text-primary)",
          lineHeight: 1.5, margin: 0, textAlign: isMobile ? "center" : "left",
        }}>
          Even with a perfect record, most Canadians are seeing double-digit increases.
        </p>

        {/* Copy toast */}
        {toastVisible && (
          <div style={{
            position: "absolute", bottom: "-40px", left: "50%", transform: "translateX(-50%)",
            background: "rgba(0,0,0,0.7)", color: "white", fontFamily: "var(--font-sans)",
            fontSize: "12px", padding: "6px 12px", borderRadius: "var(--radius-pill)",
            whiteSpace: "nowrap",
          }}>
            Link copied
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Section 5: What People Are Doing ────────────────────────────────

function ActionSegment({
  pct,
  color,
  inView,
  reducedMotion,
}: {
  pct: number;
  color: string;
  inView: boolean;
  reducedMotion: boolean;
}) {
  return (
    <div style={{
      width: reducedMotion || inView ? `${pct}%` : "0%",
      height: "100%",
      background: color,
      transition: reducedMotion ? "none" : "width 600ms ease-out",
      flexShrink: 0,
    }} />
  );
}

function ActionDot({ color }: { color: string }) {
  return (
    <span style={{
      width: "8px", height: "8px", borderRadius: "50%", background: color,
      display: "inline-block", flexShrink: 0,
    }} />
  );
}

function ActionsSection({
  actions,
  medianSavings,
  isMobile,
  isTablet,
  reducedMotion,
}: {
  actions: { staying: number; considering: number; shopping: number; switched: number };
  medianSavings: number | null;
  isMobile: boolean;
  isTablet: boolean;
  reducedMotion: boolean;
}) {
  const [ref, inView] = useInView(0.15);
  const maxW = isTablet ? 740 : 900;
  const hPad = isMobile ? 20 : isTablet ? 32 : 48;

  const segments = [
    { label: "Staying", pct: actions.staying, color: "var(--bg-hover)" },
    { label: "Considering", pct: actions.considering, color: "var(--sentiment-3-fill)" },
    { label: "Shopping", pct: actions.shopping, color: "var(--sentiment-4-fill)" },
    { label: "Switched", pct: actions.switched, color: "var(--accent-verified-fill)" },
  ];

  return (
    <div style={{ maxWidth: isMobile ? "100%" : `${maxW}px`, margin: "0 auto", padding: `0 ${hPad}px` }}>
      <FadeSection reducedMotion={reducedMotion}>
        <div style={{
          height: "1px", background: "var(--border-decorative)",
          margin: `${isMobile ? 32 : 40}px 0`,
        }} />
        <h3 style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic",
          fontSize: isMobile ? "20px" : "24px", color: "var(--text-primary)", margin: 0,
        }}>
          What people are doing about it
        </h3>
        <div style={{ marginBottom: isMobile ? "20px" : "24px" }} />
      </FadeSection>

      {/* Bar card */}
      <div
        ref={ref}
        style={{
          background: "var(--bg-surface)", borderRadius: "var(--radius-lg)",
          padding: isMobile ? "20px" : "32px", boxShadow: "var(--shadow-sm)",
        }}
      >
        {/* Stacked bar */}
        <div style={{
          height: isMobile ? "32px" : "40px",
          borderRadius: "var(--radius-sm)",
          overflow: "hidden",
          display: "flex",
          gap: "1px",
          background: "white",
        }}>
          {segments.map((s) => (
            <ActionSegment
              key={s.label}
              pct={s.pct}
              color={s.color}
              inView={inView}
              reducedMotion={reducedMotion}
            />
          ))}
        </div>

        {/* Labels */}
        {isMobile ? (
          <div style={{
            display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px", marginTop: "14px",
          }}>
            {segments.map((s) => (
              <div key={s.label} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <ActionDot color={s.color} />
                <span style={{
                  fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--text-primary)",
                }}>
                  {s.label} <span style={{ color: "var(--text-secondary)" }}>{s.pct}%</span>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div style={{
            display: "flex", justifyContent: "space-between", marginTop: "16px",
          }}>
            {segments.map((s) => (
              <div key={s.label} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <ActionDot color={s.color} />
                <span style={{
                  fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--text-primary)",
                }}>
                  {s.label} <span style={{ color: "var(--text-secondary)" }}>{s.pct}%</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Outcome callout */}
      {medianSavings !== null && medianSavings > 0 && (
        <div style={{
          background: "var(--accent-verified-light)", borderRadius: "var(--radius-md)",
          padding: isMobile ? "14px" : "16px", marginTop: "12px",
          display: "flex", alignItems: "center", gap: "8px",
        }}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0 }}>
            <path d="M2 6.5L5 9.5L10 3" stroke="var(--accent-verified)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{
            fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--accent-verified)",
          }}>
            Of those who switched, the median annual savings was ${medianSavings}.
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Section 6: CTA Footer ──────────────────────────────────────────

function CTAFooter({
  isMobile,
  isTablet,
  onPost,
  onExplore,
  reducedMotion,
}: {
  isMobile: boolean;
  isTablet: boolean;
  onPost: () => void;
  onExplore: () => void;
  reducedMotion: boolean;
}) {
  const maxW = isTablet ? 740 : 900;
  const hPad = isMobile ? 20 : isTablet ? 32 : 48;

  const btnBase: React.CSSProperties = {
    fontFamily: "var(--font-sans)", fontWeight: 500,
    fontSize: "14px", height: "48px",
    borderRadius: "var(--radius-pill)", cursor: "pointer",
    border: "none",
  };

  return (
    <div style={{ maxWidth: isMobile ? "100%" : `${maxW}px`, margin: "0 auto", padding: `0 ${hPad}px` }}>
      <FadeSection reducedMotion={reducedMotion}>
        <div style={{
          height: "1px", background: "var(--border-decorative)",
          margin: `${isMobile ? 32 : 48}px 0`,
        }} />
        <h3 style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic",
          fontSize: isMobile ? "22px" : "28px", color: "var(--text-primary)",
          margin: 0, textAlign: "center",
        }}>
          See where you stand.
        </h3>
        <div style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          justifyContent: "center",
          gap: isMobile ? "10px" : "12px",
          marginTop: "24px",
        }}>
          <button
            onClick={onPost}
            style={{
              ...btnBase,
              background: "var(--accent-primary)", color: "var(--text-on-accent)",
              width: isMobile ? "100%" : "220px",
            }}
          >
            Share your renewal
          </button>
          <button
            onClick={onExplore}
            style={{
              ...btnBase,
              background: "var(--bg-surface)", color: "var(--text-primary)",
              border: "1px solid var(--border-input)",
              width: isMobile ? "100%" : "220px",
            }}
          >
            Explore the map
          </button>
        </div>
        <div style={{
          height: isMobile ? "40px" : "60px",
          paddingBottom: isMobile ? "env(safe-area-inset-bottom)" : undefined,
        }} />
      </FadeSection>
    </div>
  );
}

// ─── Main Report Card ────────────────────────────────────────────────

interface ReportCardProps {
  open: boolean;
  onClose: () => void;
  allPins: Pin[];
  isMobile: boolean;
  isTablet: boolean;
  onPostClick: () => void;
  onFlyTo: (target: [number, number, number]) => void;
}

export default function ReportCard({
  open,
  onClose,
  allPins,
  isMobile,
  isTablet,
  onPostClick,
  onFlyTo,
}: ReportCardProps) {
  const data = useReportData(allPins);
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const [slideIn, setSlideIn] = useState(false);

  // Handle open/close transitions
  useEffect(() => {
    if (open) {
      setVisible(true);
      // Trigger slide-in on next frame
      requestAnimationFrame(() => requestAnimationFrame(() => setSlideIn(true)));
    } else {
      setSlideIn(false);
      const t = setTimeout(() => setVisible(false), reducedMotion ? 0 : 300);
      return () => clearTimeout(t);
    }
  }, [open, reducedMotion]);

  // Reset scroll when opening
  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
      setProgress(0);
    }
  }, [open]);

  // Escape key
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Scroll progress
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !open) return;
    function onScroll() {
      if (!el) return;
      const pct = el.scrollTop / (el.scrollHeight - el.clientHeight);
      setProgress(Math.min(Math.max(pct, 0), 1));
    }
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [open]);

  // Hash-based deep link: auto-open and scroll to #clean-record
  useEffect(() => {
    if (open && window.location.hash === "#clean-record") {
      setTimeout(() => {
        const el = document.getElementById("clean-record");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 500);
    }
  }, [open]);

  const handleViewOnMap = useCallback((centroid: [number, number]) => {
    onClose();
    // Small delay to let the slide-down finish before flying
    setTimeout(() => {
      const pos = latLngToPosition(centroid[0], centroid[1]);
      onFlyTo(pos);
    }, 350);
  }, [onClose, onFlyTo]);

  const handlePost = useCallback(() => {
    onClose();
    setTimeout(() => onPostClick(), 350);
  }, [onClose, onPostClick]);

  if (!visible) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        background: "var(--bg-primary)",
        transform: slideIn ? "translateY(0)" : "translateY(100%)",
        transition: reducedMotion
          ? "none"
          : slideIn
            ? "transform 400ms ease-out"
            : "transform 300ms ease-in",
      }}
    >
      {/* Progress bar */}
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, height: "2px", zIndex: 11,
        background: "transparent",
      }}>
        <div style={{
          width: `${progress * 100}%`, height: "100%",
          background: "var(--accent-primary)",
          transition: "width 100ms linear",
        }} />
      </div>

      {/* Close button */}
      <button
        onClick={onClose}
        aria-label="Close report"
        style={{
          position: "fixed",
          top: isMobile ? "max(16px, calc(env(safe-area-inset-top) + 8px))" : "16px",
          right: "16px",
          width: "36px", height: "36px",
          borderRadius: "50%",
          background: "var(--bg-surface)",
          border: "none",
          boxShadow: "var(--shadow-sm)",
          cursor: "pointer",
          zIndex: 12,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M1 1L13 13M13 1L1 13" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {/* Scrollable content */}
      <div
        ref={scrollRef}
        style={{
          position: "absolute",
          inset: 0,
          overflowY: "auto",
          overflowX: "hidden",
          scrollBehavior: reducedMotion ? "auto" : "smooth",
          WebkitOverflowScrolling: "touch",
        }}
      >
        <HeroSection
          nationalMedian={data.nationalMedian}
          totalPosts={data.totalPosts}
          isMobile={isMobile}
          isTablet={isTablet}
          reducedMotion={reducedMotion}
        />

        <ProvinceRankings
          provinces={data.provinces}
          isMobile={isMobile}
          isTablet={isTablet}
          onViewOnMap={handleViewOnMap}
          reducedMotion={reducedMotion}
        />

        <ProviderBreakdown
          providers={data.providers}
          isMobile={isMobile}
          isTablet={isTablet}
          reducedMotion={reducedMotion}
        />

        <CleanRecordSection
          cleanMedian={data.cleanRecord.median}
          claimsMedian={data.cleanRecord.withClaimsMedian}
          isMobile={isMobile}
          isTablet={isTablet}
          reducedMotion={reducedMotion}
        />

        <ActionsSection
          actions={data.actions}
          medianSavings={data.switchOutcome.medianSavings}
          isMobile={isMobile}
          isTablet={isTablet}
          reducedMotion={reducedMotion}
        />

        <CTAFooter
          isMobile={isMobile}
          isTablet={isTablet}
          onPost={handlePost}
          onExplore={onClose}
          reducedMotion={reducedMotion}
        />
      </div>
    </div>
  );
}
