"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type { Cluster } from "@/hooks/usePinClusters";
import type { Pin } from "@/data/pins";
import { fsaLookup } from "@/data/fsaLookup";
import ClusterSummary from "./ClusterSummary";
import RenewalLetterCard from "./RenewalLetterCard";

// ─── Helpers ──────────────────────────────────────────────────────────

function medianOf(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

function resolveAreaName(pins: Pin[]): string {
  if (pins.length === 0) return "This area";
  const fsa = pins[0].postalCode;
  const entry = fsaLookup[fsa];
  return entry ? `${entry.name} · ${fsa}` : fsa;
}

function getRecordCategory(pin: Pin): string {
  if (pin.insuranceType === "Auto") {
    if (pin.atFaultClaims === undefined) return "no-data";
    if (pin.atFaultClaims === 0 && (pin.minorConvictions ?? 0) === 0) return "clean";
    if (pin.atFaultClaims === 1) return "1-claim";
    if (pin.atFaultClaims >= 2) return "2+-claims";
    if ((pin.minorConvictions ?? 0) >= 1) return "1+-convictions";
    return "no-data";
  }
  if (pin.insuranceType === "Home") {
    if (pin.homeClaims === undefined) return "no-data";
    if (pin.homeClaims === 0) return "clean";
    if (pin.homeClaims === 1) return "1-claim";
    return "2+-claims";
  }
  return "no-data";
}

const RECORD_LABELS: Record<string, string> = {
  "clean": "Clean record",
  "1-claim": "1 claim",
  "2+-claims": "2+ claims",
  "1+-convictions": "1+ convictions",
  "no-data": "No data",
};

// ─── Filter types ─────────────────────────────────────────────────────

type SortMode = "highest" | "newest";

interface DrawerFilters {
  verifiedOnly: boolean;
  postalCodes: Set<string>;
  record: string | null; // record category key or null
}

// ─── Props ────────────────────────────────────────────────────────────

interface ClusterDrawerProps {
  cluster: Cluster | null;
  onClose: () => void;
  isMobile: boolean;
  isTablet?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────

export default function ClusterDrawer({
  cluster,
  onClose,
  isMobile,
  isTablet = false,
}: ClusterDrawerProps) {
  const [visible, setVisible] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);

  // Expand/collapse state — only one card at a time
  const [expandedPinId, setExpandedPinId] = useState<string | null>(null);

  // Sort + filter state
  const [sort, setSort] = useState<SortMode>("highest");
  const [filters, setFilters] = useState<DrawerFilters>({ verifiedOnly: false, postalCodes: new Set(), record: null });

  // Dropdown open state
  const [openDropdown, setOpenDropdown] = useState<"postal" | "record" | null>(null);
  const postalPillRef = useRef<HTMLDivElement>(null);
  const recordPillRef = useRef<HTMLDivElement>(null);

  // Mobile drag-to-dismiss
  const [dragY, setDragY] = useState(0);
  const dragStartY = useRef(0);
  const isDragging = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  // Reset state when cluster changes
  useEffect(() => {
    if (cluster) {
      setShouldRender(true);
      setDragY(0);
      setExpandedPinId(null);
      setSort("highest");
      setFilters({ verifiedOnly: false, postalCodes: new Set(), record: null });
      setOpenDropdown(null);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
    } else {
      setVisible(false);
      const timer = setTimeout(() => setShouldRender(false), 300);
      return () => clearTimeout(timer);
    }
  }, [cluster]);

  // Escape to close
  useEffect(() => {
    if (!cluster) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (openDropdown) {
          setOpenDropdown(null);
        } else {
          onClose();
        }
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [cluster, onClose, openDropdown]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!openDropdown) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-filter-dropdown]")) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [openDropdown]);

  // Scroll expanded card to the top of the scrollable area on expand
  const prevExpandedRef = useRef<string | null>(null);
  useEffect(() => {
    const isExpand = expandedPinId !== null && prevExpandedRef.current !== expandedPinId;
    prevExpandedRef.current = expandedPinId;
    // Only scroll on expand, not on collapse
    if (!isExpand || !expandedPinId || !feedRef.current) return;
    const card = feedRef.current.querySelector(`[data-pin-id="${expandedPinId}"]`) as HTMLElement | null;
    if (!card) return;
    // Wait one frame for the expand animation to start
    requestAnimationFrame(() => {
      if (!feedRef.current) return;
      // Use bounding rects to compute scroll offset reliably
      // regardless of nesting depth
      const feedRect = feedRef.current.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const scrollOffset = cardRect.top - feedRect.top + feedRef.current.scrollTop;
      feedRef.current.scrollTo({
        top: scrollOffset - 8, // 8px breathing room
        behavior: "smooth",
      });
    });
  }, [expandedPinId]);

  // Mobile touch handlers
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
    const panelHeight = panelRef.current?.offsetHeight ?? 400;
    if (dragY > panelHeight * 0.3) {
      onClose();
    }
    setDragY(0);
  }, [dragY, onClose]);

  // ─── Derived data ─────────────────────────────────────────────────

  const allPins = cluster?.pins ?? [];

  // FSA breakdown for dropdown
  const fsaBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPins) counts.set(p.postalCode, (counts.get(p.postalCode) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [allPins]);

  // Record breakdown for dropdown
  const recordBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPins) {
      const cat = getRecordCategory(p);
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    // Ordered: clean, 1-claim, 2+-claims, 1+-convictions, no-data
    const order = ["clean", "1-claim", "2+-claims", "1+-convictions", "no-data"];
    return order.filter((k) => (counts.get(k) ?? 0) > 0).map((k) => ({ key: k, label: RECORD_LABELS[k], count: counts.get(k)! }));
  }, [allPins]);

  // Are any filters active?
  const filtersActive = filters.verifiedOnly || filters.postalCodes.size > 0 || filters.record !== null;

  // Filter pins
  const filteredPins = useMemo(() => {
    let pins = allPins;
    if (filters.verifiedOnly) pins = pins.filter((p) => p.verified);
    if (filters.postalCodes.size > 0) pins = pins.filter((p) => filters.postalCodes.has(p.postalCode));
    if (filters.record) pins = pins.filter((p) => getRecordCategory(p) === filters.record);
    return pins;
  }, [allPins, filters]);

  // Sort filtered pins
  const sortedPins = useMemo(() => {
    const sorted = [...filteredPins];
    if (sort === "highest") {
      sorted.sort((a, b) => b.percentageChange - a.percentageChange);
    } else {
      sorted.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    }
    return sorted;
  }, [filteredPins, sort]);

  // Stats for header
  const headerStats = useMemo(() => {
    const vCount = filteredPins.filter((p) => p.verified).length;
    const med = medianOf(filteredPins.map((p) => p.percentageChange));
    return { total: filteredPins.length, fullTotal: allPins.length, verified: vCount, median: med };
  }, [filteredPins, allPins]);

  // Filter label for AI summary
  const filterLabel = useMemo(() => {
    if (!filtersActive) return null;
    const parts: string[] = [];
    if (filters.verifiedOnly) parts.push("Verified");
    if (filters.postalCodes.size === 1) parts.push([...filters.postalCodes][0]);
    if (filters.postalCodes.size > 1) parts.push(`${filters.postalCodes.size} areas`);
    if (filters.record) parts.push(RECORD_LABELS[filters.record]);
    return parts.join(" · ");
  }, [filtersActive, filters]);

  // Postal code pill label
  const postalPillLabel = useMemo(() => {
    if (filters.postalCodes.size === 0) {
      return fsaBreakdown.length > 0 ? fsaBreakdown[0][0] : "Area";
    }
    if (filters.postalCodes.size === 1) return [...filters.postalCodes][0];
    return `${filters.postalCodes.size} areas`;
  }, [filters.postalCodes, fsaBreakdown]);

  const areaName = useMemo(() => {
    if (!cluster) return "";
    return resolveAreaName(cluster.pins);
  }, [cluster]);

  // Handlers
  const handleToggleCard = useCallback((pinId: string) => {
    setExpandedPinId((prev) => (prev === pinId ? null : pinId));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ verifiedOnly: false, postalCodes: new Set(), record: null });
    setOpenDropdown(null);
  }, []);

  const togglePostalCode = useCallback((fsa: string) => {
    setFilters((prev) => {
      const next = new Set(prev.postalCodes);
      if (next.has(fsa)) next.delete(fsa);
      else next.add(fsa);
      return { ...prev, postalCodes: next };
    });
  }, []);

  const setRecordFilter = useCallback((key: string | null) => {
    setFilters((prev) => ({ ...prev, record: prev.record === key ? null : key }));
    setOpenDropdown(null);
  }, []);

  if (!shouldRender || !cluster) return null;

  const isDesktop = !isMobile && !isTablet;
  const drawerWidth = isDesktop ? 440 : isTablet ? 400 : "100%";

  return (
    <>
      {/* Backdrop */}
      <div
        style={{
          position: "fixed", inset: 0, zIndex: 14,
          background: visible ? "rgba(0,0,0,0.12)" : "transparent",
          transition: "background 300ms ease",
          pointerEvents: visible ? "auto" : "none",
        }}
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-label={`Cluster detail: ${areaName}`}
        style={
          isMobile
            ? {
                position: "fixed", bottom: 0, left: 0, right: 0, maxHeight: "75vh", zIndex: 15,
                transform: visible ? `translateY(${dragY}px)` : "translateY(100%)",
                transition: isDragging.current ? "none" : "transform 300ms cubic-bezier(0.32, 0.72, 0, 1)",
                pointerEvents: "auto", display: "flex", flexDirection: "column" as const,
              }
            : {
                position: "fixed", top: 0, right: 0, bottom: 0, width: drawerWidth, maxWidth: "100vw", zIndex: 15,
                transform: visible ? "translateX(0)" : "translateX(100%)",
                transition: "transform 300ms cubic-bezier(0.32, 0.72, 0, 1)",
                pointerEvents: "auto", display: "flex", flexDirection: "column" as const,
              }
        }
        onTouchStart={isMobile ? onTouchStart : undefined}
        onTouchMove={isMobile ? onTouchMove : undefined}
        onTouchEnd={isMobile ? onTouchEnd : undefined}
      >
        <div
          style={{
            flex: 1, display: "flex", flexDirection: "column",
            background: "var(--bg-card, #FFFFFF)",
            borderRadius: isMobile ? "var(--radius-lg, 16px) var(--radius-lg, 16px) 0 0" : "0",
            boxShadow: isMobile ? "0 -4px 24px rgba(0,0,0,0.08)" : "-4px 0 24px rgba(0,0,0,0.08)",
            overflow: "hidden",
          }}
        >
          {/* ─── Header ─── */}
          <div style={{ padding: isMobile ? "8px 20px 10px" : "20px 24px 10px", flexShrink: 0 }}>
            {isMobile && (
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "8px" }}>
                <div style={{ width: "40px", height: "4px", borderRadius: "2px", background: "rgba(0,0,0,0.15)" }} />
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h2 style={{
                  fontFamily: "var(--font-serif, 'EB Garamond', serif)", fontStyle: "italic",
                  fontSize: "18px", fontWeight: 600, color: "var(--text-primary, #2B2B2B)", margin: 0, lineHeight: 1.3,
                }}>
                  {areaName}
                </h2>
                <p style={{
                  fontFamily: "var(--font-sans, 'Inter', sans-serif)", fontSize: "12px",
                  color: "var(--text-tertiary, #999)", margin: "2px 0 0",
                }}>
                  {filtersActive
                    ? `${headerStats.total} of ${headerStats.fullTotal} posts · ${headerStats.verified} verified · Median +${headerStats.median}%`
                    : `${headerStats.total} posts · ${headerStats.verified} verified · Median +${headerStats.median}%`
                  }
                </p>
              </div>

              <button
                onClick={onClose} aria-label="Close drawer"
                style={{
                  width: "28px", height: "28px", borderRadius: "50%", background: "rgba(0,0,0,0.04)",
                  border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                  flexShrink: 0, marginLeft: "12px",
                }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 2L10 10M10 2L2 10" stroke="var(--text-tertiary, #999)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>

          {/* ─── Filter bar (sticky) ─── */}
          <div
            style={{
              padding: isMobile ? "0 16px 10px" : "0 20px 10px",
              borderBottom: "1px solid var(--border-default, rgba(0,0,0,0.08))",
              flexShrink: 0,
            }}
          >
            {/* Row 1: Sort toggles */}
            <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
              <SortPill label="Highest first" active={sort === "highest"} onClick={() => setSort("highest")} />
              <SortPill label="Newest first" active={sort === "newest"} onClick={() => setSort("newest")} />
            </div>

            {/* Row 2: Filter pills (horizontally scrollable on mobile) */}
            <div style={{ position: "relative" }}>
              <div
                style={{
                  display: "flex", gap: "6px", overflowX: "auto",
                  scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
                  paddingRight: isMobile ? "20px" : 0,
                }}
              >
                {/* All pill */}
                <FilterPill
                  label="All"
                  active={!filtersActive}
                  variant={!filtersActive ? "primary" : "default"}
                  onClick={resetFilters}
                />

                {/* Verified pill */}
                <FilterPill
                  label="Verified"
                  active={filters.verifiedOnly}
                  variant={filters.verifiedOnly ? "verified" : "default"}
                  icon={
                    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
                      <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z"
                        fill={filters.verifiedOnly ? "white" : "var(--accent-verified-fill, #4AADA1)"} />
                    </svg>
                  }
                  onClick={() => setFilters((f) => ({ ...f, verifiedOnly: !f.verifiedOnly }))}
                />

                {/* Postal code pill */}
                {fsaBreakdown.length > 1 && (
                  <div ref={postalPillRef} data-filter-dropdown>
                    <FilterPill
                      label={postalPillLabel}
                      active={filters.postalCodes.size > 0}
                      variant={filters.postalCodes.size > 0 ? "active" : "default"}
                      chevron
                      onClick={() => setOpenDropdown(openDropdown === "postal" ? null : "postal")}
                    />
                  </div>
                )}

                {/* Record pill */}
                {recordBreakdown.length > 1 && (
                  <div ref={recordPillRef} data-filter-dropdown>
                    <FilterPill
                      label={filters.record ? RECORD_LABELS[filters.record] : "Record"}
                      active={filters.record !== null}
                      variant={filters.record !== null ? "active" : "default"}
                      chevron
                      onClick={() => setOpenDropdown(openDropdown === "record" ? null : "record")}
                    />
                  </div>
                )}
              </div>

              {/* Fade hint on mobile */}
              {isMobile && (
                <div
                  style={{
                    position: "absolute", top: 0, right: 0, bottom: 0, width: "20px",
                    background: "linear-gradient(to left, var(--bg-card, #fff), transparent)",
                    pointerEvents: "none",
                  }}
                />
              )}
            </div>
          </div>

          {/* ─── Dropdown menus (rendered outside overflow container, fixed position) ─── */}
          {openDropdown === "postal" && postalPillRef.current && (
            <FixedDropdown anchorEl={postalPillRef.current}>
              {fsaBreakdown.map(([fsa, count]) => (
                <DropdownRow
                  key={fsa}
                  label={fsa}
                  count={count}
                  selected={filters.postalCodes.has(fsa)}
                  onClick={() => togglePostalCode(fsa)}
                />
              ))}
            </FixedDropdown>
          )}
          {openDropdown === "record" && recordPillRef.current && (
            <FixedDropdown anchorEl={recordPillRef.current}>
              {recordBreakdown.map((r) => (
                <DropdownRow
                  key={r.key}
                  label={r.label}
                  count={r.count}
                  selected={filters.record === r.key}
                  onClick={() => setRecordFilter(r.key)}
                />
              ))}
            </FixedDropdown>
          )}

          {/* ─── Scrollable content ─── */}
          <div
            ref={feedRef}
            style={{
              flex: 1, overflowY: "auto",
              padding: isMobile ? "12px 16px" : "16px 20px",
              paddingBottom: isMobile ? "max(16px, env(safe-area-inset-bottom))" : "24px",
            }}
          >
            {/* AI Summary */}
            <ClusterSummary pins={filteredPins} filterLabel={filterLabel} clusterId={cluster.id} />

            {/* Letter feed */}
            {sortedPins.length === 0 ? (
              <div style={{
                display: "flex", flexDirection: "column", alignItems: "center",
                padding: "32px 0", gap: "8px",
              }}>
                <p style={{
                  fontFamily: "var(--font-serif, 'EB Garamond', serif)", fontStyle: "italic",
                  fontSize: "14px", color: "var(--text-tertiary, #999)", margin: 0,
                }}>
                  No posts match these filters.
                </p>
                {filtersActive && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    style={{
                      fontFamily: "var(--font-sans, 'Inter', sans-serif)", fontSize: "12px",
                      color: "var(--accent-primary-text, #3A6B90)", background: "none",
                      border: "none", cursor: "pointer", textDecoration: "underline",
                      textUnderlineOffset: "2px", padding: 0,
                    }}
                  >
                    Try removing a filter
                  </button>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {sortedPins.map((pin) => (
                  <div key={pin.id} data-pin-id={pin.id}>
                    <RenewalLetterCard
                      pin={pin}
                      expanded={expandedPinId === pin.id}
                      onToggle={() => handleToggleCard(pin.id)}
                      isMobile={isMobile}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Sort pill ────────────────────────────────────────────────────────

function SortPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontFamily: "var(--font-sans, 'Inter', sans-serif)", fontSize: "11px", fontWeight: 500,
        height: "26px", padding: "0 10px", borderRadius: "var(--radius-pill, 20px)",
        border: active ? "1px solid var(--text-primary, #2B2B2B)" : "1px solid var(--border-input, rgba(0,0,0,0.12))",
        background: active ? "var(--text-primary, #2B2B2B)" : "transparent",
        color: active ? "white" : "var(--text-secondary, #666)",
        cursor: "pointer", whiteSpace: "nowrap", transition: "all 150ms ease",
      }}
    >
      {label}
    </button>
  );
}

// ─── Filter pill ──────────────────────────────────────────────────────

function FilterPill({
  label, active, variant, onClick, icon, chevron,
}: {
  label: string;
  active: boolean;
  variant: "default" | "primary" | "verified" | "active";
  onClick: () => void;
  icon?: React.ReactNode;
  chevron?: boolean;
}) {
  const styles: Record<string, React.CSSProperties> = {
    default: {
      background: "var(--bg-surface, #F5F5F0)", color: "var(--text-secondary, #666)",
      border: "1px solid var(--border-input, rgba(0,0,0,0.12))",
    },
    primary: {
      background: "var(--text-primary, #2B2B2B)", color: "white",
      border: "1px solid var(--text-primary, #2B2B2B)",
    },
    verified: {
      background: "var(--accent-verified, #277A6F)", color: "white",
      border: "1px solid var(--accent-verified, #277A6F)",
    },
    active: {
      background: "var(--accent-primary-light, #E3EDF4)", color: "var(--accent-primary-text, #3A6B90)",
      border: "1px solid rgba(58,107,144,0.25)",
    },
  };

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontFamily: "var(--font-serif, 'EB Garamond', serif)", fontSize: "12px",
        height: "30px", padding: "0 12px", borderRadius: "var(--radius-pill, 20px)",
        cursor: "pointer", whiteSpace: "nowrap", transition: "all 150ms ease",
        display: "flex", alignItems: "center", gap: "4px", flexShrink: 0,
        ...styles[variant],
      }}
    >
      {icon}
      {label}
      {chevron && (
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none" style={{ marginLeft: "2px" }}>
          <path d="M2 3L4 5L6 3" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

// ─── Fixed-position dropdown (avoids overflow clipping) ──────────────

function FixedDropdown({ anchorEl, children }: { anchorEl: HTMLElement; children: React.ReactNode }) {
  const rect = anchorEl.getBoundingClientRect();
  return (
    <div
      data-filter-dropdown
      style={{
        position: "fixed",
        top: rect.bottom + 4,
        left: rect.left,
        background: "var(--bg-surface, #F5F5F0)",
        boxShadow: "var(--shadow-lg, 0 8px 30px rgba(0,0,0,0.12))",
        borderRadius: "var(--radius-md, 10px)",
        border: "1px solid var(--border-default, rgba(0,0,0,0.08))",
        minWidth: "160px", maxHeight: "160px", overflowY: "auto",
        zIndex: 30, padding: "4px 0",
      }}
    >
      {children}
    </div>
  );
}

function DropdownRow({
  label, count, selected, onClick,
}: {
  label: string; count: number; selected: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        width: "100%", height: "36px", padding: "0 12px",
        background: selected ? "rgba(58,107,144,0.08)" : "transparent",
        border: "none", cursor: "pointer", transition: "background 100ms ease",
      }}
      onMouseEnter={(e) => { if (!selected) e.currentTarget.style.background = "rgba(0,0,0,0.03)"; }}
      onMouseLeave={(e) => { if (!selected) e.currentTarget.style.background = "transparent"; }}
    >
      <span style={{
        fontFamily: "var(--font-serif, 'EB Garamond', serif)", fontSize: "13px",
        color: selected ? "var(--accent-primary-text, #3A6B90)" : "var(--text-primary, #2B2B2B)",
        fontWeight: selected ? 600 : 400,
      }}>
        {label}
      </span>
      <span style={{
        fontFamily: "var(--font-mono, monospace)", fontSize: "10px",
        color: "var(--text-tertiary, #999)",
      }}>
        ({count})
      </span>
    </button>
  );
}
