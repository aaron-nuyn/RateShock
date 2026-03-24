"use client";

import { useState, useMemo } from "react";
import { Pin, SENTIMENT_COLORS } from "@/data/pins";
import { getProviderColor } from "@/data/providerColors";

export type ColorMode = "sentiment" | "provider";

export interface FilterState {
  colorMode: ColorMode;
  selectedProviders: Set<string>;
}

interface FilterPanelProps {
  allPins: Pin[];
  filter: FilterState;
  onChange: (filter: FilterState) => void;
  isMobile?: boolean;
  mobileExpanded?: boolean;
  onMobileClose?: () => void;
}

export default function FilterPanel({ allPins, filter, onChange, isMobile = false, mobileExpanded = false, onMobileClose }: FilterPanelProps) {
  const [expanded, setExpanded] = useState(false);

  const isExpanded = isMobile ? mobileExpanded : expanded;

  const providerStats = useMemo(() => {
    const map = new Map<string, { count: number; totalPct: number; activelyShoppingCount: number }>();
    for (const pin of allPins) {
      const existing = map.get(pin.provider) ?? { count: 0, totalPct: 0, activelyShoppingCount: 0 };
      existing.count++;
      existing.totalPct += pin.percentageChange;
      if (pin.action === "Actively shopping") existing.activelyShoppingCount++;
      map.set(pin.provider, existing);
    }
    return Array.from(map.entries())
      .map(([name, stats]) => ({
        name,
        count: stats.count,
        avgPct: Math.round(stats.totalPct / stats.count),
        shoppingPct: Math.round((stats.activelyShoppingCount / stats.count) * 100),
        color: getProviderColor(name),
      }))
      .sort((a, b) => b.count - a.count);
  }, [allPins]);

  const selectedSummary = useMemo(() => {
    if (filter.selectedProviders.size === 0) return null;
    const names = Array.from(filter.selectedProviders);
    const matching = allPins.filter((p) => filter.selectedProviders.has(p.provider));
    const totalPct = matching.reduce((s, p) => s + p.percentageChange, 0);
    const avgPct = matching.length > 0 ? Math.round(totalPct / matching.length) : 0;
    const shopping = matching.filter((p) => p.action === "Actively shopping").length;
    const shoppingPct = matching.length > 0 ? Math.round((shopping / matching.length) * 100) : 0;
    return { names: names.join(", "), count: matching.length, avgPct, shoppingPct };
  }, [allPins, filter.selectedProviders]);

  const toggleProvider = (name: string) => {
    const next = new Set(filter.selectedProviders);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    onChange({ ...filter, selectedProviders: next });
  };

  const handleClose = () => {
    if (isMobile) {
      onMobileClose?.();
    } else {
      setExpanded(false);
    }
  };

  if (isMobile && !isExpanded) return null;

  return (
    <div
      className="absolute pointer-events-auto"
      style={
        isMobile
          ? { top: "56px", left: 0, right: 0, zIndex: 99, padding: "8px 16px" }
          : { top: "78px", left: "24px", zIndex: 12 }
      }
    >
      {/* Collapsed pill — desktop only */}
      {!isMobile && !isExpanded && (
        <button
          onClick={() => setExpanded(true)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            fontFamily: "var(--font-sans)",
            fontWeight: 500,
            fontSize: "13px",
            color: "var(--text-primary)",
            background: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            borderRadius: "var(--radius-pill)",
            padding: "8px 14px",
            cursor: "pointer",
            boxShadow: "var(--shadow-sm)",
            transition: "background var(--transition-normal)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-muted)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "var(--bg-card)")}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="M2 3H14L10 8.5V12L6 14V8.5L2 3Z" stroke="var(--text-primary)" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
          Filter
          {filter.selectedProviders.size > 0 && (
            <span
              style={{
                background: "var(--accent-primary)",
                color: "var(--text-on-accent)",
                borderRadius: "var(--radius-pill)",
                fontSize: "10px",
                padding: "1px 6px",
                marginLeft: "2px",
              }}
            >
              {filter.selectedProviders.size}
            </span>
          )}
        </button>
      )}

      {/* Expanded card */}
      {isExpanded && (
        <div
          style={{
            width: isMobile ? "100%" : "280px",
            background: "var(--bg-card)",
            borderRadius: "var(--radius-lg)",
            boxShadow: "var(--shadow-md)",
            padding: "16px",
            fontFamily: "var(--font-sans)",
          }}
        >
          {/* Header with close */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <span style={{ fontWeight: 500, fontSize: "13px", color: "var(--text-primary)" }}>Filter</span>
            <button
              onClick={handleClose}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: "16px", color: "var(--text-tertiary)", padding: "0 2px", lineHeight: 1 }}
              aria-label="Close filter panel"
            >
              ✕
            </button>
          </div>

          {/* Color by toggle */}
          <div style={{ marginBottom: "14px" }}>
            <div style={{ fontSize: "9px", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Color by
            </div>
            <div role="tablist" aria-label="Color mode" style={{ display: "flex", gap: "16px" }}>
              {(["sentiment", "provider"] as const).map((mode) => (
                <button
                  key={mode}
                  role="tab"
                  aria-selected={filter.colorMode === mode}
                  onClick={() => onChange({ ...filter, colorMode: mode })}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    fontFamily: "var(--font-sans)",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: filter.colorMode === mode ? "var(--accent-primary)" : "var(--text-tertiary)",
                    padding: "0 0 4px 0",
                    borderBottom: filter.colorMode === mode ? "2px solid var(--accent-primary)" : "2px solid transparent",
                    textTransform: "capitalize",
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Provider legend */}
          {filter.colorMode === "provider" && (
            <div role="tabpanel" style={{ maxHeight: "220px", overflowY: "auto", marginBottom: selectedSummary ? "12px" : "0" }}>
              {providerStats.map(({ name, count, color }) => {
                const selected = filter.selectedProviders.has(name);
                const dimmed = filter.selectedProviders.size > 0 && !selected;
                return (
                  <button
                    key={name}
                    onClick={() => toggleProvider(name)}
                    aria-pressed={selected}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "6px 8px",
                      background: selected ? "rgba(0,0,0,0.03)" : "transparent",
                      border: "none",
                      borderRadius: "var(--radius-sm)",
                      cursor: "pointer",
                      opacity: dimmed ? 0.4 : 1,
                      transition: "opacity var(--transition-fast)",
                    }}
                  >
                    <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: color, flexShrink: 0 }} />
                    <span style={{ flex: 1, textAlign: "left", fontSize: "12px", color: "var(--text-primary)", fontWeight: selected ? 500 : 400 }}>
                      {name}
                    </span>
                    <span style={{ fontSize: "11px", color: "var(--text-tertiary)" }}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Sentiment legend */}
          {filter.colorMode === "sentiment" && (
            <div role="tabpanel" style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {[
                { label: "Content", level: 1 },
                { label: "Okay", level: 2 },
                { label: "Annoyed", level: 3 },
                { label: "Frustrated", level: 4 },
                { label: "Furious", level: 5 },
              ].map(({ label, level }) => (
                <div key={level} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: SENTIMENT_COLORS[level] }} />
                  <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{label}</span>
                </div>
              ))}
            </div>
          )}

          {/* Selected provider summary */}
          {selectedSummary && (
            <div
              style={{
                background: "var(--bg-muted)",
                borderRadius: "var(--radius-sm)",
                padding: "10px 12px",
                fontSize: "11px",
                color: "var(--text-secondary)",
                lineHeight: 1.5,
              }}
            >
              <strong style={{ color: "var(--text-primary)" }}>{selectedSummary.names}</strong>
              {" · "}{selectedSummary.count} posts in view
              {" · "}avg +{selectedSummary.avgPct}%
              {" · "}{selectedSummary.shoppingPct}% actively shopping
            </div>
          )}
        </div>
      )}
    </div>
  );
}
