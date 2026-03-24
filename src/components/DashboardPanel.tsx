"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type { Pin } from "@/data/pins";
import { useReportData, type ProvinceData, type ProviderData } from "@/hooks/useReportData";
import { latLngToPosition } from "@/utils/geoProjection";

// ─── Shared dashboard interaction state ──────────────────────────────

export interface DashboardMapState {
  highlightedProvince: string | null;
  selectedProvince: string | null;
  highlightedProvider: string | null;
  selectedProvider: string | null;
  highlightedAction: string | null;
  highlightedClaimsFilter: "clean" | "claims" | null;
}

export const EMPTY_DASHBOARD_STATE: DashboardMapState = {
  highlightedProvince: null,
  selectedProvince: null,
  highlightedProvider: null,
  selectedProvider: null,
  highlightedAction: null,
  highlightedClaimsFilter: null,
};

// ─── Helpers ─────────────────────────────────────────────────────────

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

/** Animated counter */
function useCountUp(target: number, duration: number, trigger: boolean, rm: boolean): number {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!trigger) { setVal(0); return; }
    if (rm) { setVal(target); return; }
    const start = performance.now();
    let raf: number;
    function tick() {
      const t = Math.min((performance.now() - start) / duration, 1);
      setVal(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, trigger, rm]);
  return val;
}

// ─── Section 1: Header + National Stat ───────────────────────────────

function HeaderSection({
  nationalMedian,
  totalPosts,
  ready,
  rm,
}: {
  nationalMedian: number;
  totalPosts: number;
  ready: boolean;
  rm: boolean;
}) {
  const animVal = useCountUp(nationalMedian, 800, ready, rm);
  const sent = sentimentFor(rm ? nationalMedian : animVal);

  return (
    <div style={{
      opacity: ready ? 1 : 0,
      transform: ready ? "translateY(0)" : "translateY(8px)",
      transition: rm ? "none" : "opacity 400ms ease-out, transform 400ms ease-out",
    }}>
      {/* Title row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "18px",
          color: "var(--text-primary)",
        }}>
          Report Card
        </span>
        <span style={{
          fontFamily: "var(--font-serif)", fontSize: "12px", color: "var(--text-tertiary)",
        }}>
          2026 · {totalPosts.toLocaleString()} posts
        </span>
      </div>

      {/* National stat */}
      <div style={{ marginTop: "16px" }}>
        <div style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "48px",
          fontWeight: 500, color: SENT_TEXT[sent], lineHeight: 1,
        }}>
          +{animVal}%
        </div>
        <div style={{
          fontFamily: "var(--font-serif)", fontSize: "12px", color: "var(--text-tertiary)",
          marginTop: "2px",
        }}>
          national median
        </div>
      </div>

      <div style={{
        height: "1px", background: "var(--border-decorative)", margin: "20px 0",
      }} />
    </div>
  );
}

// ─── Section 2: Province Heat Strip ──────────────────────────────────

function ProvinceHeatStrip({
  provinces,
  selectedProvince,
  onHover,
  onClick,
  ready,
  rm,
  isMobile,
}: {
  provinces: ProvinceData[];
  selectedProvince: string | null;
  onHover: (code: string | null) => void;
  onClick: (code: string | null) => void;
  ready: boolean;
  rm: boolean;
  isMobile: boolean;
}) {
  const maxMedian = provinces.length > 0 ? provinces[0].median : 1;
  const [tooltipIdx, setTooltipIdx] = useState<number | null>(null);
  const rowH = isMobile ? 36 : 32;

  return (
    <div style={{
      opacity: ready ? 1 : 0,
      transform: ready ? "translateY(0)" : "translateY(8px)",
      transition: rm ? "none" : "opacity 400ms ease-out 80ms, transform 400ms ease-out 80ms",
    }}>
      {provinces.map((prov, i) => {
        const sent = sentimentFor(prov.median);
        const barPct = Math.min((prov.median / maxMedian) * 100, 100);
        const isSelected = selectedProvince === prov.code;
        const isPublic = prov.isPublic;

        return (
          <div key={prov.code} style={{ position: "relative" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                height: `${rowH}px`,
                cursor: "pointer",
                borderLeft: isSelected ? "3px solid var(--accent-primary)" : "3px solid transparent",
                background: isSelected ? "var(--bg-surface-muted)" : "transparent",
                paddingLeft: "8px",
                paddingRight: "4px",
                transition: "background 150ms ease",
              }}
              onMouseEnter={() => { onHover(prov.code); if (!isMobile) setTooltipIdx(i); }}
              onMouseLeave={() => { onHover(null); setTooltipIdx(null); }}
              onClick={() => {
                onClick(isSelected ? null : prov.code);
                if (isMobile) setTooltipIdx(tooltipIdx === i ? null : i);
              }}
            >
              {/* Province code */}
              <span style={{
                fontFamily: "var(--font-sans)", fontSize: "11px", fontWeight: 500,
                color: isPublic ? "var(--accent-verified)" : "var(--text-secondary)",
                width: "28px", flexShrink: 0,
              }}>
                {prov.code}
              </span>

              {/* Heat bar */}
              <div style={{
                flex: 1, height: "24px", position: "relative",
                marginRight: "8px",
              }}>
                <div style={{
                  height: "100%",
                  width: rm || ready ? `${barPct}%` : "0%",
                  borderRadius: "0 2px 2px 0",
                  background: SENT_FILL[sent],
                  transition: rm ? "none" : `width 400ms ease-out ${i * 40}ms`,
                }} />
              </div>

              {/* Percentage */}
              <span style={{
                fontFamily: "var(--font-mono)", fontSize: "12px",
                color: SENT_TEXT[sent], width: "40px", textAlign: "right", flexShrink: 0,
              }}>
                +{prov.median}%
              </span>

              {/* Post count (hidden on mobile) */}
              {!isMobile && (
                <span style={{
                  fontFamily: "var(--font-mono)", fontSize: "10px",
                  color: "var(--text-tertiary)", width: "32px", textAlign: "right", flexShrink: 0,
                }}>
                  {prov.postCount}
                </span>
              )}
            </div>

            {/* Tooltip — desktop: on hover; mobile: inline expansion on tap */}
            {isMobile ? (
              tooltipIdx === i && (
                <div style={{
                  padding: "8px 8px 8px 39px",
                  fontFamily: "var(--font-serif)", fontSize: "11px",
                  color: "var(--text-secondary)", lineHeight: 1.4,
                  background: "var(--bg-surface-muted)",
                }}>
                  Top provider: <strong>{prov.topProvider.name}</strong> (+{prov.topProvider.median}%)
                  {" · "}{prov.shoppingPercent}% shopping
                  {prov.cleanRecordMedian !== null && (
                    <> · Clean record: <span style={{ color: "var(--accent-verified)" }}>+{prov.cleanRecordMedian}%</span></>
                  )}
                </div>
              )
            ) : (
              tooltipIdx === i && (
                <div style={{
                  position: "absolute",
                  right: "-8px",
                  top: "100%",
                  background: "var(--bg-surface)",
                  boxShadow: "var(--shadow-md)",
                  borderRadius: "var(--radius-sm)",
                  padding: "8px 12px",
                  fontFamily: "var(--font-serif)", fontSize: "11px",
                  color: "var(--text-secondary)", lineHeight: 1.4,
                  maxWidth: "200px", whiteSpace: "nowrap",
                  zIndex: 110,
                }}>
                  Top provider: <strong>{prov.topProvider.name}</strong> (+{prov.topProvider.median}%)
                  {" · "}{prov.shoppingPercent}% shopping
                  {prov.cleanRecordMedian !== null && (
                    <> · Clean record: <span style={{ color: "var(--accent-verified)" }}>+{prov.cleanRecordMedian}%</span></>
                  )}
                </div>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Section 3: Provider Dot Plot ────────────────────────────────────

function ProviderDotPlot({
  providers,
  selectedProvider,
  onHover,
  onClick,
  ready,
  rm,
  isMobile,
}: {
  providers: ProviderData[];
  selectedProvider: string | null;
  onHover: (name: string | null) => void;
  onClick: (name: string | null) => void;
  ready: boolean;
  rm: boolean;
  isMobile: boolean;
}) {
  const maxPct = providers.length > 0 ? Math.ceil(providers[0].nationalMedian / 10) * 10 : 30;
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const nameW = isMobile ? 48 : 52;
  const ticks = Array.from({ length: Math.floor(maxPct / 10) + 1 }, (_, i) => i * 10);

  return (
    <div style={{
      opacity: ready ? 1 : 0,
      transform: ready ? "translateY(0)" : "translateY(8px)",
      transition: rm ? "none" : "opacity 400ms ease-out 240ms, transform 400ms ease-out 240ms",
    }}>
      <div style={{
        height: "1px", background: "var(--border-decorative)", margin: "16px 0",
      }} />
      <div style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "14px",
        color: "var(--text-primary)", marginBottom: "12px",
      }}>
        Providers
      </div>

      {/* Axis */}
      <div style={{ paddingLeft: `${nameW}px`, position: "relative", marginBottom: "4px" }}>
        <div style={{
          height: "1px", background: "var(--border-decorative)", width: "100%",
        }} />
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2px" }}>
          {ticks.map((t) => (
            <span key={t} style={{
              fontFamily: "var(--font-mono)", fontSize: "9px", color: "var(--text-tertiary)",
            }}>
              {t}%
            </span>
          ))}
        </div>
      </div>

      {/* Provider rows */}
      {providers.map((prov, i) => {
        const sent = sentimentFor(prov.nationalMedian);
        const dotPos = (prov.nationalMedian / maxPct) * 100;
        const isSelected = selectedProvider === prov.name;
        const isHovered = hoveredIdx === i;
        // Range positions
        const rangeLeft = (prov.bestArea.median / maxPct) * 100;
        const rangeRight = (prov.worstArea.median / maxPct) * 100;

        return (
          <div
            key={prov.name}
            style={{
              display: "flex",
              alignItems: "center",
              height: "26px",
              cursor: "pointer",
              borderLeft: isSelected ? "3px solid var(--accent-primary)" : "3px solid transparent",
              paddingLeft: isSelected ? "5px" : "8px",
              position: "relative",
            }}
            onMouseEnter={() => { onHover(prov.name); setHoveredIdx(i); }}
            onMouseLeave={() => { onHover(null); setHoveredIdx(null); }}
            onClick={() => onClick(isSelected ? null : prov.name)}
          >
            {/* Name */}
            <span style={{
              fontFamily: "var(--font-serif)", fontSize: "12px", color: "var(--text-primary)",
              width: `${nameW}px`, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}>
              {isMobile ? prov.name.slice(0, 5) : prov.name.slice(0, 8)}
              {prov.name.length > (isMobile ? 5 : 8) ? "\u2026" : ""}
            </span>

            {/* Axis area with range line + dot */}
            <div style={{ flex: 1, position: "relative", height: "100%" }}>
              {/* Range line */}
              <div style={{
                position: "absolute",
                left: `${rangeLeft}%`,
                width: `${rangeRight - rangeLeft}%`,
                top: "50%",
                height: isHovered ? "2px" : "1px",
                background: SENT_FILL[sent],
                opacity: isHovered ? 1 : 0.3,
                transform: "translateY(-50%)",
                transition: "height 150ms ease, opacity 150ms ease",
              }} />
              {/* Dot */}
              <div style={{
                position: "absolute",
                left: `${dotPos}%`,
                top: "50%",
                width: rm || ready ? "8px" : "0px",
                height: rm || ready ? "8px" : "0px",
                borderRadius: "50%",
                background: SENT_FILL[sent],
                transform: "translate(-50%, -50%)",
                transition: rm ? "none" : `width 200ms ease-out ${i * 100}ms, height 200ms ease-out ${i * 100}ms`,
              }} />
            </div>

            {/* Percentage */}
            <span style={{
              fontFamily: "var(--font-mono)", fontSize: "11px",
              color: SENT_TEXT[sent], width: "38px", textAlign: "right", flexShrink: 0,
              marginLeft: "6px",
            }}>
              +{prov.nationalMedian}%
            </span>

            {/* Tooltip on hover */}
            {isHovered && !isMobile && (
              <div style={{
                position: "absolute",
                left: `${nameW + 8}px`,
                top: "100%",
                background: "var(--bg-surface)",
                boxShadow: "var(--shadow-md)",
                borderRadius: "var(--radius-sm)",
                padding: "6px 10px",
                fontFamily: "var(--font-serif)", fontSize: "11px",
                color: "var(--text-secondary)",
                whiteSpace: "nowrap", zIndex: 110,
              }}>
                Worst: <span style={{ color: "var(--sentiment-5-text)" }}>{prov.worstArea.name} (+{prov.worstArea.median}%)</span>
                {" · "}Best: <span style={{ color: "var(--sentiment-1-text)" }}>{prov.bestArea.name} (+{prov.bestArea.median}%)</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Section 4: Clean Record vs Claims ───────────────────────────────

function CleanRecordSection({
  cleanMedian,
  claimsMedian,
  onHover,
  ready,
  rm,
}: {
  cleanMedian: number;
  claimsMedian: number;
  onHover: (filter: "clean" | "claims" | null) => void;
  ready: boolean;
  rm: boolean;
}) {
  const animClean = useCountUp(cleanMedian, 800, ready, rm);
  const animClaims = useCountUp(claimsMedian, 800, ready, rm);
  const gap = claimsMedian - cleanMedian;

  return (
    <div style={{
      opacity: ready ? 1 : 0,
      transform: ready ? "translateY(0)" : "translateY(8px)",
      transition: rm ? "none" : "opacity 400ms ease-out 320ms, transform 400ms ease-out 320ms",
    }}>
      <div style={{
        height: "1px", background: "var(--border-decorative)", margin: "16px 0",
      }} />
      <div style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "14px",
        color: "var(--text-primary)", marginBottom: "12px",
      }}>
        Clean record gap
      </div>

      <div style={{
        display: "flex", alignItems: "center", gap: "0px",
      }}>
        {/* Clean side */}
        <div
          style={{ flex: 1, textAlign: "center", cursor: "default", padding: "8px 0" }}
          onMouseEnter={() => onHover("clean")}
          onMouseLeave={() => onHover(null)}
        >
          <div style={{
            fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "28px",
            fontWeight: 500, color: "var(--sentiment-1-text)", lineHeight: 1,
          }}>
            +{animClean}%
          </div>
          <div style={{
            fontFamily: "var(--font-serif)", fontSize: "11px", color: "var(--text-tertiary)",
            marginTop: "4px",
          }}>
            clean record
          </div>
        </div>

        {/* Gap connector */}
        <div style={{
          display: "flex", alignItems: "center", flexShrink: 0,
        }}>
          <div style={{ width: "12px", height: "1px", background: "var(--border-decorative)" }} />
          <span style={{
            fontFamily: "var(--font-mono)", fontSize: "10px", color: "var(--text-tertiary)",
            background: "var(--bg-surface)", borderRadius: "var(--radius-pill)",
            padding: "2px 8px", whiteSpace: "nowrap",
          }}>
            {gap}pt gap
          </span>
          <div style={{ width: "12px", height: "1px", background: "var(--border-decorative)" }} />
        </div>

        {/* Claims side */}
        <div
          style={{ flex: 1, textAlign: "center", cursor: "default", padding: "8px 0" }}
          onMouseEnter={() => onHover("claims")}
          onMouseLeave={() => onHover(null)}
        >
          <div style={{
            fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "28px",
            fontWeight: 500, color: "var(--sentiment-4-text)", lineHeight: 1,
          }}>
            +{animClaims}%
          </div>
          <div style={{
            fontFamily: "var(--font-serif)", fontSize: "11px", color: "var(--text-tertiary)",
            marginTop: "4px",
          }}>
            with claims
          </div>
        </div>
      </div>

      <p style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "13px",
        color: "var(--text-secondary)", margin: "12px 0 0", lineHeight: 1.4,
      }}>
        Perfect records still seeing double digits.
      </p>
    </div>
  );
}

// ─── Section 5: Action Ring Chart ────────────────────────────────────

function DonutChart({
  segments,
  size,
  strokeW,
  centerLabel,
  centerSub,
  ready,
  rm,
}: {
  segments: { pct: number; color: string }[];
  size: number;
  strokeW: number;
  centerLabel: string;
  centerSub: string;
  ready: boolean;
  rm: boolean;
}) {
  const r = (size - strokeW) / 2;
  const C = 2 * Math.PI * r;
  const gap = 3;
  let offset = 0;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        {segments.map((seg, i) => {
          const arcLen = (seg.pct / 100) * C - gap;
          const dash = `${Math.max(0, arcLen)} ${C - Math.max(0, arcLen)}`;
          const off = -offset;
          offset += (seg.pct / 100) * C;

          return (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeW}
              strokeDasharray={dash}
              strokeDashoffset={rm || ready ? off : -C}
              strokeLinecap="butt"
              style={{
                transition: rm ? "none" : `stroke-dashoffset 300ms ease-out ${i * 50}ms`,
              }}
            />
          );
        })}
      </g>
      <text
        x={size / 2}
        y={size / 2 - 4}
        textAnchor="middle"
        dominantBaseline="central"
        style={{
          fontFamily: "var(--font-mono)", fontSize: "14px",
          fill: "var(--text-tertiary)",
        }}
      >
        {centerLabel}
      </text>
      <text
        x={size / 2}
        y={size / 2 + 12}
        textAnchor="middle"
        dominantBaseline="central"
        style={{
          fontFamily: "var(--font-mono)", fontSize: "9px",
          fill: "var(--text-tertiary)",
        }}
      >
        {centerSub}
      </text>
    </svg>
  );
}

function ActionSection({
  actions,
  totalPosts,
  medianSavings,
  onHover,
  ready,
  rm,
  isMobile,
}: {
  actions: { staying: number; considering: number; shopping: number; switched: number };
  totalPosts: number;
  medianSavings: number | null;
  onHover: (action: string | null) => void;
  ready: boolean;
  rm: boolean;
  isMobile: boolean;
}) {
  const [hoveredAction, setHoveredAction] = useState<string | null>(null);

  const items = [
    { key: "Staying", label: "Staying", pct: actions.staying, color: "var(--bg-hover)" },
    { key: "Considering switching", label: "Considering", pct: actions.considering, color: "var(--sentiment-3-fill)" },
    { key: "Actively shopping", label: "Shopping", pct: actions.shopping, color: "var(--sentiment-4-fill)" },
    { key: "Already switched", label: "Switched", pct: actions.switched, color: "var(--accent-verified-fill)" },
  ];

  const ringSize = isMobile ? 100 : 120;

  return (
    <div style={{
      opacity: ready ? 1 : 0,
      transform: ready ? "translateY(0)" : "translateY(8px)",
      transition: rm ? "none" : "opacity 400ms ease-out 400ms, transform 400ms ease-out 400ms",
    }}>
      <div style={{
        height: "1px", background: "var(--border-decorative)", margin: "16px 0",
      }} />
      <div style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "14px",
        color: "var(--text-primary)", marginBottom: "12px",
      }}>
        What people are doing
      </div>

      <div style={{
        display: isMobile ? "flex" : "flex",
        flexDirection: isMobile ? "column" : "row",
        alignItems: isMobile ? "center" : "center",
        gap: isMobile ? "12px" : "16px",
      }}>
        {/* Ring chart */}
        <div style={{ flexShrink: 0 }}>
          <DonutChart
            segments={items.map((it) => ({ pct: it.pct, color: it.color }))}
            size={ringSize}
            strokeW={20}
            centerLabel={totalPosts.toLocaleString()}
            centerSub="posts"
            ready={ready}
            rm={rm}
          />
        </div>

        {/* Legend */}
        <div style={{
          display: isMobile ? "grid" : "flex",
          gridTemplateColumns: isMobile ? "1fr 1fr" : undefined,
          flexDirection: isMobile ? undefined : "column",
          gap: isMobile ? "6px 16px" : "2px",
          flex: 1,
        }}>
          {items.map((it) => (
            <div
              key={it.key}
              style={{
                display: "flex", alignItems: "center", gap: "6px",
                height: "24px", cursor: "default",
                padding: "0 4px",
                background: hoveredAction === it.key ? "var(--bg-surface-muted)" : "transparent",
                borderRadius: "4px",
                transition: "background 150ms ease",
              }}
              onMouseEnter={() => { onHover(it.key); setHoveredAction(it.key); }}
              onMouseLeave={() => { onHover(null); setHoveredAction(null); }}
            >
              <span style={{
                width: "6px", height: "6px", borderRadius: "50%",
                background: it.color, flexShrink: 0,
              }} />
              <span style={{
                fontFamily: "var(--font-serif)", fontSize: "12px", color: "var(--text-primary)",
              }}>
                {it.label}
              </span>
              <span style={{
                fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--text-secondary)",
                marginLeft: "auto",
              }}>
                {it.pct}%
              </span>
            </div>
          ))}

          {/* Savings hint on Switched hover */}
          {hoveredAction === "Already switched" && medianSavings !== null && medianSavings > 0 && (
            <div style={{
              fontFamily: "var(--font-serif)", fontSize: "11px",
              color: "var(--accent-verified)", padding: "0 4px",
              gridColumn: isMobile ? "1 / -1" : undefined,
            }}>
              Median savings: ${medianSavings}/yr
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Section 6: Footer ───────────────────────────────────────────────

function DashboardFooter({
  onPost,
  ready,
  rm,
}: {
  onPost: () => void;
  ready: boolean;
  rm: boolean;
}) {
  return (
    <div style={{
      marginTop: "16px",
      opacity: ready ? 1 : 0,
      transition: rm ? "none" : "opacity 400ms ease-out 480ms",
    }}>
      <button
        onClick={onPost}
        style={{
          fontFamily: "var(--font-serif)", fontSize: "13px",
          color: "var(--accent-primary-text)",
          background: "none", border: "none", padding: 0, cursor: "pointer",
        }}
      >
        Share yours →
      </button>
      <div style={{
        fontFamily: "var(--font-serif)", fontSize: "10px",
        color: "var(--text-tertiary)", marginTop: "6px",
      }}>
        Data from all submissions · Updated live
      </div>
    </div>
  );
}

// ─── Main Dashboard Panel ────────────────────────────────────────────

interface DashboardPanelProps {
  open: boolean;
  onClose: () => void;
  allPins: Pin[];
  isMobile: boolean;
  isTablet: boolean;
  dashboardState: DashboardMapState;
  onDashboardStateChange: (state: DashboardMapState) => void;
  onFlyTo: (target: [number, number, number]) => void;
  onPostClick: () => void;
}

export default function DashboardPanel({
  open,
  onClose,
  allPins,
  isMobile,
  isTablet,
  dashboardState,
  onDashboardStateChange,
  onFlyTo,
  onPostClick,
}: DashboardPanelProps) {
  const data = useReportData(allPins);
  const rm = useReducedMotion();
  const [contentReady, setContentReady] = useState(false);

  // Panel width based on viewport
  const panelW = isMobile ? 0 : isTablet ? 360 : 420;

  // ── Desktop/tablet: slide-in panel ──
  // Content stagger: becomes ready after the panel slide-in finishes
  useEffect(() => {
    if (open && !isMobile) {
      const t = setTimeout(() => setContentReady(true), rm ? 0 : 380);
      return () => clearTimeout(t);
    }
    if (!open) setContentReady(false);
  }, [open, isMobile, rm]);

  // ── Mobile: bottom sheet state ──
  const [sheetY, setSheetY] = useState(0);
  const dragStartY = useRef(0);
  const isDragging = useRef(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && isMobile) {
      setSheetY(0);
      const t = setTimeout(() => setContentReady(true), rm ? 0 : 330);
      return () => clearTimeout(t);
    }
    if (!open) { setContentReady(false); setSheetY(0); }
  }, [open, isMobile, rm]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
    isDragging.current = true;
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging.current) return;
    const dy = e.touches[0].clientY - dragStartY.current;
    setSheetY(Math.max(0, dy));
  }, []);

  const handleTouchEnd = useCallback(() => {
    isDragging.current = false;
    const sheetH = typeof window !== "undefined" ? window.innerHeight * 0.65 : 500;
    if (sheetY > sheetH * 0.3) {
      onClose();
    } else {
      setSheetY(0);
    }
  }, [sheetY, onClose]);

  // ── Escape key ──
  useEffect(() => {
    if (!open || isMobile) return;
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, isMobile, onClose]);

  // ── Interaction handlers ──
  const handleProvinceHover = useCallback((code: string | null) => {
    onDashboardStateChange({ ...dashboardState, highlightedProvince: code });
  }, [dashboardState, onDashboardStateChange]);

  const handleProvinceClick = useCallback((code: string | null) => {
    const newState = { ...dashboardState, selectedProvince: code };
    onDashboardStateChange(newState);

    if (code) {
      const prov = data.provinces.find((p) => p.code === code);
      if (prov) {
        const pos = latLngToPosition(prov.centroid[0], prov.centroid[1]);
        onFlyTo(pos);
      }
    }
    // Deselect: zoom back to national view
    if (!code) {
      onFlyTo([0, 0, 0] as [number, number, number]);
    }
  }, [dashboardState, onDashboardStateChange, data.provinces, onFlyTo]);

  const handleProviderHover = useCallback((name: string | null) => {
    onDashboardStateChange({ ...dashboardState, highlightedProvider: name });
  }, [dashboardState, onDashboardStateChange]);

  const handleProviderClick = useCallback((name: string | null) => {
    onDashboardStateChange({ ...dashboardState, selectedProvider: name });
  }, [dashboardState, onDashboardStateChange]);

  const handleActionHover = useCallback((action: string | null) => {
    onDashboardStateChange({ ...dashboardState, highlightedAction: action });
  }, [dashboardState, onDashboardStateChange]);

  const handleClaimsHover = useCallback((filter: "clean" | "claims" | null) => {
    onDashboardStateChange({ ...dashboardState, highlightedClaimsFilter: filter });
  }, [dashboardState, onDashboardStateChange]);

  // ── Dashboard content (shared between desktop and mobile) ──
  const content = (
    <>
      <HeaderSection
        nationalMedian={data.nationalMedian}
        totalPosts={data.totalPosts}
        ready={contentReady}
        rm={rm}
      />
      <ProvinceHeatStrip
        provinces={data.provinces}
        selectedProvince={dashboardState.selectedProvince}
        onHover={handleProvinceHover}
        onClick={handleProvinceClick}
        ready={contentReady}
        rm={rm}
        isMobile={isMobile}
      />
      <ProviderDotPlot
        providers={data.providers}
        selectedProvider={dashboardState.selectedProvider}
        onHover={handleProviderHover}
        onClick={handleProviderClick}
        ready={contentReady}
        rm={rm}
        isMobile={isMobile}
      />
      <CleanRecordSection
        cleanMedian={data.cleanRecord.median}
        claimsMedian={data.cleanRecord.withClaimsMedian}
        onHover={handleClaimsHover}
        ready={contentReady}
        rm={rm}
      />
      <ActionSection
        actions={data.actions}
        totalPosts={data.totalPosts}
        medianSavings={data.switchOutcome.medianSavings}
        onHover={handleActionHover}
        ready={contentReady}
        rm={rm}
        isMobile={isMobile}
      />
      <DashboardFooter
        onPost={onPostClick}
        ready={contentReady}
        rm={rm}
      />
    </>
  );

  // ── Mobile: bottom sheet ──
  if (isMobile) {
    if (!open) return null;

    const sheetH = typeof window !== "undefined" ? window.innerHeight * 0.65 : 500;

    return (
      <div
        ref={sheetRef}
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          height: `${sheetH}px`,
          background: "var(--bg-primary)",
          borderRadius: "20px 20px 0 0",
          boxShadow: "0 -8px 32px rgba(0,0,0,0.08)",
          zIndex: 100,
          transform: `translateY(${sheetY}px)`,
          transition: isDragging.current ? "none" : rm ? "none" : "transform 300ms ease-out",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Drag handle */}
        <div
          style={{
            padding: "12px 0 8px",
            display: "flex",
            justifyContent: "center",
            cursor: "grab",
            flexShrink: 0,
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div style={{
            width: "40px", height: "4px", borderRadius: "2px",
            background: "rgba(0,0,0,0.1)",
          }} />
        </div>

        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: "12px",
            right: "16px",
            width: "28px",
            height: "28px",
            borderRadius: "50%",
            background: "none",
            border: "none",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--text-tertiary)",
          }}
        >
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
            <path d="M1 1L13 13M13 1L1 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        {/* Scrollable content */}
        <div
          className="dashboard-scroll"
          style={{
            flex: 1,
            overflowY: "auto",
            overflowX: "hidden",
            padding: "0 20px 20px",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {content}
        </div>
      </div>
    );
  }

  // ── Desktop/Tablet: side panel ──
  return (
    <div
      style={{
        width: `${panelW}px`,
        flexShrink: 0,
        marginLeft: open ? "0" : `-${panelW}px`,
        transition: rm ? "none" : "margin-left 350ms ease-out",
        overflow: "hidden",
        borderRight: "1px solid var(--border-decorative)",
        zIndex: 100,
        position: "relative",
      }}
    >
      <div
        className="dashboard-scroll"
        style={{
          width: `${panelW}px`,
          height: "100vh",
          overflowY: "auto",
          overflowX: "hidden",
          background: "var(--bg-primary)",
          padding: "24px",
          boxSizing: "border-box",
        }}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: "16px",
            right: "16px",
            width: "28px",
            height: "28px",
            borderRadius: "50%",
            background: "none",
            border: "none",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--text-tertiary)",
            zIndex: 2,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = "var(--text-secondary)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-tertiary)"; }}
        >
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
            <path d="M1 1L13 13M13 1L1 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        {content}
      </div>
    </div>
  );
}
