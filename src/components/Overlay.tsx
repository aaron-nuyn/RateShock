"use client";

import { useState, useCallback, useMemo, useRef, useEffect, type FormEvent } from "react";
import { isValidPostalCode, lookupFSA, fsaLookup, type FSAEntry } from "@/data/fsaLookup";
import { latLngToPosition } from "@/utils/geoProjection";

interface OverlayProps {
  onFlyTo: (target: [number, number, number]) => void;
  onPostClick: () => void;
  onVerifyClick: () => void;
  currentPostalCode: string;
  onPostalCodeChange: (fsa: string) => void;
  entryComplete?: boolean;
  playEntry?: boolean;
  isMobile?: boolean;
  isTablet?: boolean;
  onFilterClick?: () => void;
  lensActive?: boolean;
  onLensToggle?: () => void;
  onReportCardClick?: () => void;
  reducedMotion?: boolean;
}

export default function Overlay({
  onFlyTo,
  onPostClick,
  onVerifyClick,
  currentPostalCode,
  onPostalCodeChange,
  entryComplete = true,
  playEntry = false,
  isMobile = false,
  isTablet = false,
  onFilterClick,
  lensActive = false,
  onLensToggle,
  onReportCardClick,
  reducedMotion = false,
}: OverlayProps) {
  const [searchValue, setSearchValue] = useState("");
  const [resolvedName, setResolvedName] = useState<string | null>(null);
  const [showAutoComplete, setShowAutoComplete] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  // Micro-shake states
  const [shakeX, setShakeX] = useState(0);
  const [flyShakeX, setFlyShakeX] = useState(0);

  // Layer 5 — UI chrome entrance: staggered fade + slide
  const [logoReady, setLogoReady] = useState(!playEntry);
  const [buttonsReady, setButtonsReady] = useState(!playEntry);
  const [searchReady, setSearchReady] = useState(!playEntry);

  useEffect(() => {
    if (!playEntry) return;
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setLogoReady(true));
    });
    const t1 = setTimeout(() => setButtonsReady(true), 150);
    const t2 = setTimeout(() => setSearchReady(true), 600);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [playEntry]);

  // Helper text (desktop only) — fades in at 1500ms, fades out at 5000ms
  const [helperVisible, setHelperVisible] = useState(true);
  const [helperOpacity, setHelperOpacity] = useState(playEntry ? 0 : 1);

  // Mobile touch toast — one-time "Pinch to zoom · Tap a pin to read"
  const [showTouchToast, setShowTouchToast] = useState(false);
  const [touchToastOpacity, setTouchToastOpacity] = useState(0);

  // Mobile keyboard handling for search bar
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  // Mobile touch toast — shows once after entry completes
  useEffect(() => {
    if (!isMobile || typeof window === "undefined") return;
    if (!sessionStorage.getItem("rateshock-touch-seen") && entryComplete) {
      setShowTouchToast(true);
      requestAnimationFrame(() => setTouchToastOpacity(1));
      const fadeTimer = setTimeout(() => setTouchToastOpacity(0), 3000);
      const removeTimer = setTimeout(() => {
        setShowTouchToast(false);
        sessionStorage.setItem("rateshock-touch-seen", "1");
      }, 3500);
      return () => {
        clearTimeout(fadeTimer);
        clearTimeout(removeTimer);
      };
    }
  }, [isMobile, entryComplete]);

  // Helper text: fade in at 1500ms over 400ms, fade out at 5000ms over 1000ms
  useEffect(() => {
    if (isMobile || !helperVisible) return;
    if (sessionStorage.getItem("rateshock-helper-seen")) {
      setHelperVisible(false);
      return;
    }
    const fadeIn = setTimeout(() => setHelperOpacity(1), playEntry ? 1500 : 0);
    const fadeOut = setTimeout(() => setHelperOpacity(0), 5000);
    const remove = setTimeout(() => {
      setHelperVisible(false);
      sessionStorage.setItem("rateshock-helper-seen", "1");
    }, 6000);
    return () => {
      clearTimeout(fadeIn);
      clearTimeout(fadeOut);
      clearTimeout(remove);
    };
  }, [isMobile, helperVisible, playEntry]);

  // Listen for visual viewport resize (mobile keyboard)
  useEffect(() => {
    if (!isMobile || typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    function onResize() {
      const vv = window.visualViewport;
      if (!vv) return;
      const offset = window.innerHeight - vv.height;
      setKeyboardOffset(offset > 50 ? offset : 0);
    }
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, [isMobile]);

  // Close autocomplete on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowAutoComplete(false);
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const autoCompleteResults = useMemo(() => {
    if (!searchValue || resolvedName) return [];
    const q = searchValue.replace(/\s/g, "").toUpperCase();
    if (q.length < 1) return [];
    const results: { fsa: string; entry: FSAEntry }[] = [];
    for (const [fsa, entry] of Object.entries(fsaLookup)) {
      if (fsa.startsWith(q) || entry.name.toLowerCase().includes(searchValue.toLowerCase())) {
        results.push({ fsa, entry });
        if (results.length >= 6) break;
      }
    }
    return results;
  }, [searchValue, resolvedName]);

  const triggerFlyShake = useCallback(() => {
    if (reducedMotion) return;
    setFlyShakeX(2);
    setTimeout(() => setFlyShakeX(-1.5), 75);
    setTimeout(() => setFlyShakeX(1), 150);
    setTimeout(() => setFlyShakeX(0), 225);
  }, [reducedMotion]);

  const handleSearch = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      setSearchError(null);
      const cleaned = searchValue.replace(/\s/g, "").toUpperCase();

      // Validate format: must be at least a valid FSA (letter-digit-letter)
      if (cleaned.length < 3 || !/^[A-Z]\d[A-Z]/.test(cleaned)) {
        setSearchError("Enter a valid postal code (e.g. M5V)");
        return;
      }

      if (!isValidPostalCode(cleaned)) {
        const fsa = cleaned.substring(0, 3);
        const entry = fsaLookup[fsa];
        if (entry) {
          const pos = latLngToPosition(entry.lat, entry.lng);
          onFlyTo(pos);
          setResolvedName(`${fsa} — ${entry.name}`);
          onPostalCodeChange(fsa);
          setShowAutoComplete(false);
          triggerFlyShake();
          return;
        }
        // Valid format but no data for this FSA
        setSearchError("No data for this area yet — be the first to post.");
        return;
      }
      const entry = lookupFSA(cleaned);
      if (entry) {
        const pos = latLngToPosition(entry.lat, entry.lng);
        onFlyTo(pos);
        const fsa = cleaned.substring(0, 3);
        setResolvedName(`${fsa} — ${entry.name}`);
        onPostalCodeChange(fsa);
        setShowAutoComplete(false);
        triggerFlyShake();
      } else {
        setSearchError("No data for this area yet — be the first to post.");
      }
    },
    [searchValue, onFlyTo, onPostalCodeChange, triggerFlyShake]
  );

  const selectAutoComplete = useCallback(
    (fsa: string, entry: FSAEntry) => {
      const pos = latLngToPosition(entry.lat, entry.lng);
      onFlyTo(pos);
      setResolvedName(`${fsa} — ${entry.name}`);
      onPostalCodeChange(fsa);
      setShowAutoComplete(false);
    },
    [onFlyTo, onPostalCodeChange]
  );

  // Very narrow mobile: show icon-only buttons
  const showIconOnly = isMobile && typeof window !== "undefined" && window.innerWidth < 360;

  return (
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 10 }}>
      {/* ─── Mobile top bar ─── */}
      {isMobile ? (
        <div
          className="pointer-events-auto"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            height: "56px",
            paddingTop: "env(safe-area-inset-top)",
            background: "rgba(245,245,240,0.9)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 16px",
            paddingLeft: "max(16px, env(safe-area-inset-left))",
            paddingRight: "max(16px, env(safe-area-inset-right))",
            opacity: logoReady ? 1 : 0,
            transform: logoReady ? "translateY(0)" : "translateY(-8px)",
            transition: "opacity 500ms ease-out, transform 500ms ease-out",
          }}
        >
          {/* Logo */}
          <h1
            style={{
              fontFamily: "var(--font-serif)",
              fontStyle: "italic",
              fontWeight: 600,
              fontSize: "18px",
              color: "var(--text-primary)",
              lineHeight: 1.2,
              margin: 0,
              letterSpacing: "0.02em",
            }}
          >
            RateShock
          </h1>

          {/* Right side: filter + action buttons */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {/* Filter icon button */}
            {onFilterClick && (
              <button
                onClick={onFilterClick}
                aria-label="Toggle filters"
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M2 3H14L10 8.5V12L6 14V8.5L2 3Z" stroke="var(--text-primary)" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
              </button>
            )}

            {/* Report Card icon button (mobile) */}
            {onReportCardClick && (
              <button
                onClick={onReportCardClick}
                aria-label="Report Card"
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <rect x="1" y="8" width="3" height="6" rx="0.5" fill="var(--text-primary)" />
                  <rect x="6.5" y="5" width="3" height="9" rx="0.5" fill="var(--text-primary)" />
                  <rect x="12" y="2" width="3" height="12" rx="0.5" fill="var(--text-primary)" />
                </svg>
              </button>
            )}

            {showIconOnly ? (
              <>
                {/* Icon-only Post button */}
                <button
                  onClick={onPostClick}
                  aria-label="Create a post"
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-input)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path d="M8 3V13M3 8H13" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
                {/* Icon-only Verify button */}
                <button
                  onClick={onVerifyClick}
                  aria-label="Verify a renewal letter"
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    background: "var(--accent-primary)",
                    border: "1px solid rgba(39,122,111,0.4)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                    <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="var(--accent-verified-fill)" />
                    <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </>
            ) : (
              <>
                {/* Post button — secondary */}
                <button
                  onClick={onPostClick}
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontWeight: 500,
                    fontSize: "12px",
                    color: "var(--text-primary)",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-input)",
                    borderRadius: "var(--radius-pill)",
                    height: "32px",
                    padding: "0 12px",
                    cursor: "pointer",
                  }}
                >
                  Post
                </button>
                {/* Verify button — primary */}
                <button
                  onClick={onVerifyClick}
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontWeight: 500,
                    fontSize: "12px",
                    color: "var(--text-on-accent)",
                    background: "var(--accent-primary)",
                    border: "1px solid rgba(39,122,111,0.4)",
                    borderRadius: "var(--radius-pill)",
                    height: "32px",
                    padding: "0 12px",
                    cursor: "pointer",
                  }}
                >
                  {isTablet ? "Verify a Letter" : "Verify"}
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* ─── Desktop: Logo + tagline ─── */}
          <div
            className="absolute top-6 left-6"
            style={{
              opacity: logoReady ? 1 : 0,
              transform: logoReady ? "translateY(0)" : "translateY(-8px)",
              transition: "opacity 500ms ease-out, transform 500ms ease-out",
            }}
          >
            <h1
              style={{
                fontFamily: "var(--font-serif)",
                fontStyle: "italic",
                fontWeight: 600,
                fontSize: "22px",
                color: "var(--text-primary)",
                lineHeight: 1.2,
                margin: 0,
                letterSpacing: "0.02em",
              }}
            >
              RateShock
            </h1>
            <p
              style={{
                fontFamily: "var(--font-sans)",
                fontWeight: 400,
                fontSize: "13px",
                color: "var(--text-tertiary)",
                margin: "4px 0 0 0",
              }}
            >
              See what Canadians are really paying.
            </p>
          </div>

          {/* ─── Desktop: Action buttons ─── */}
          <div
            className="absolute top-6 right-6 flex gap-2 pointer-events-auto"
            style={{
              opacity: buttonsReady ? 1 : 0,
              transform: buttonsReady ? "translateY(0)" : "translateY(-8px)",
              transition: "opacity 500ms ease-out, transform 500ms ease-out",
            }}
          >
            {/* Report Card button — desktop */}
            {onReportCardClick && (
              <button
                onClick={onReportCardClick}
                style={{
                  fontFamily: "var(--font-sans)",
                  fontWeight: 500,
                  fontSize: "14px",
                  color: "var(--text-primary)",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-input)",
                  borderRadius: "var(--radius-pill)",
                  height: "36px",
                  padding: "0 16px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  transition: "background var(--transition-normal), border-color var(--transition-normal)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "var(--bg-card-hover)";
                  e.currentTarget.style.borderColor = "rgba(0,0,0,0.2)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "var(--bg-card)";
                  e.currentTarget.style.borderColor = "var(--border-input)";
                }}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
                  <rect x="1" y="8" width="3" height="6" rx="0.5" fill="var(--text-primary)" />
                  <rect x="6.5" y="5" width="3" height="9" rx="0.5" fill="var(--text-primary)" />
                  <rect x="12" y="2" width="3" height="12" rx="0.5" fill="var(--text-primary)" />
                </svg>
                Report Card
              </button>
            )}
            {/* Post button — secondary */}
            <button
              onClick={onPostClick}
              style={{
                fontFamily: "var(--font-sans)",
                fontWeight: 500,
                fontSize: "14px",
                color: "var(--text-primary)",
                background: "var(--bg-card)",
                border: "1px solid var(--border-input)",
                borderRadius: "var(--radius-pill)",
                height: "36px",
                padding: "0 16px",
                cursor: "pointer",
                transition: "background var(--transition-normal), border-color var(--transition-normal)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--bg-card-hover)";
                e.currentTarget.style.borderColor = "rgba(0,0,0,0.2)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "var(--bg-card)";
                e.currentTarget.style.borderColor = "var(--border-input)";
              }}
            >
              Post
            </button>
            {/* Primary CTA */}
            <button
              onClick={onVerifyClick}
              style={{
                fontFamily: "var(--font-sans)",
                fontWeight: 500,
                fontSize: "14px",
                color: "var(--text-on-accent)",
                background: "var(--accent-primary)",
                border: "1px solid rgba(39,122,111,0.4)",
                borderRadius: "var(--radius-pill)",
                height: "36px",
                padding: "0 16px",
                cursor: "pointer",
                transition: "background var(--transition-normal), border-color var(--transition-normal)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--accent-primary-hover)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "var(--accent-primary)";
              }}
            >
              Verify a Letter
            </button>
          </div>
        </>
      )}

      {/* ─── Desktop helper text — fades in at 1500ms, fades out at 5000ms ─── */}
      {!isMobile && helperVisible && (
        <div className="absolute bottom-6 right-6">
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "11px",
              color: "var(--text-tertiary)",
              margin: 0,
              opacity: helperOpacity,
              transition: helperOpacity > 0
                ? "opacity 400ms ease"
                : "opacity 1000ms ease",
            }}
          >
            Drag to pan · Scroll to zoom · Ctrl+scroll to tilt
          </p>
        </div>
      )}

      {/* ─── Mobile touch toast ─── */}
      {isMobile && showTouchToast && (
        <div
          style={{
            position: "fixed",
            bottom: `${80 + keyboardOffset}px`,
            left: "50%",
            transform: "translateX(-50%)",
            background: "rgba(0,0,0,0.6)",
            color: "var(--text-on-accent)",
            fontFamily: "var(--font-sans)",
            fontSize: "12px",
            fontWeight: 500,
            padding: "8px 16px",
            borderRadius: "var(--radius-pill)",
            whiteSpace: "nowrap",
            opacity: touchToastOpacity,
            transition: "opacity 500ms ease",
            zIndex: 90,
            pointerEvents: "none",
            paddingBottom: "max(8px, env(safe-area-inset-bottom))",
          }}
        >
          Drag to pan · Pinch to zoom · Tap a letter to read
        </div>
      )}

      {/* ─── Lens toggle button ─── */}
      {onLensToggle && (
        <button
          onClick={onLensToggle}
          className="pointer-events-auto"
          aria-label={lensActive ? "Deactivate lens" : "Activate lens"}
          aria-pressed={lensActive}
          style={{
            position: "fixed",
            bottom: isMobile ? `${76 + keyboardOffset}px` : "48px",
            right: isMobile ? "16px" : "24px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            height: "32px",
            padding: "0 12px",
            borderRadius: "var(--radius-pill)",
            background: lensActive ? "var(--accent-primary)" : "rgba(255,255,255,0.85)",
            backdropFilter: lensActive ? "none" : "blur(8px)",
            WebkitBackdropFilter: lensActive ? "none" : "blur(8px)",
            border: lensActive ? "1px solid var(--accent-primary)" : "1px solid var(--border-default)",
            boxShadow: "var(--shadow-sm)",
            cursor: "pointer",
            fontFamily: "var(--font-sans)",
            fontWeight: 500,
            fontSize: "12px",
            color: lensActive ? "var(--text-on-accent)" : "var(--text-primary)",
            zIndex: 12,
            transition: "background var(--transition-normal), color var(--transition-normal), border-color var(--transition-normal)",
          }}
        >
          {/* Magnifying glass icon */}
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
            <circle
              cx="7"
              cy="7"
              r="5"
              stroke={lensActive ? "white" : "var(--text-primary)"}
              strokeWidth="1.5"
            />
            <line
              x1="10.5"
              y1="10.5"
              x2="14"
              y2="14"
              stroke={lensActive ? "white" : "var(--text-primary)"}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          Lens
        </button>
      )}

      {/* ─── Search bar ─── */}
      <div
        ref={searchRef}
        className="pointer-events-auto"
        style={
          isMobile
            ? {
                position: "fixed",
                bottom: `${16 + keyboardOffset}px`,
                left: "16px",
                right: "16px",
                opacity: searchReady ? 1 : 0,
                transform: searchReady ? "translateY(0)" : "translateY(12px)",
                transition: "opacity 500ms ease-out, transform 500ms ease-out, bottom 200ms ease",
                zIndex: 90,
                paddingBottom: "env(safe-area-inset-bottom)",
              }
            : {
                position: "absolute",
                bottom: "24px",
                left: "50%",
                transform: searchReady ? "translateX(-50%)" : "translateX(-50%) translateY(12px)",
                opacity: searchReady ? 1 : 0,
                transition: "opacity 500ms ease-out, transform 500ms ease-out",
              }
        }
      >
        <form onSubmit={handleSearch} role="search" aria-label="Search by postal code">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              width: isMobile ? "100%" : "360px",
              height: "48px",
              background: "rgba(255,255,255,0.85)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              border: searchError
                ? "1px solid var(--sentiment-5-text, #C03030)"
                : searchFocused ? "1px solid var(--border-focus)" : "1px solid var(--border-default)",
              borderRadius: "var(--radius-xl)",
              boxShadow: searchFocused
                ? "0 4px 16px rgba(0,0,0,0.08)"
                : "var(--shadow-sm)",
              padding: "0 16px",
              gap: "10px",
              position: "relative",
              transform: `translateX(${shakeX + flyShakeX}px)`,
              transition: "border-color var(--transition-normal), box-shadow var(--transition-normal), transform 120ms ease-out",
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
              <circle cx="7" cy="7" r="5.5" stroke="var(--text-tertiary)" strokeWidth="1.5" />
              <line x1="11" y1="11" x2="14" y2="14" stroke="var(--text-tertiary)" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              value={resolvedName ?? searchValue}
              onChange={(e) => {
                setSearchValue(e.target.value);
                setResolvedName(null);
                setSearchError(null);
                setShowAutoComplete(true);
                if (!reducedMotion) {
                  const dir = Math.random() < 0.5 ? 1.5 : -1.5;
                  setShakeX(dir);
                  setTimeout(() => setShakeX(0), 120);
                }
              }}
              onFocus={() => {
                if (resolvedName) {
                  setSearchValue("");
                  setResolvedName(null);
                }
                setShowAutoComplete(true);
                setSearchFocused(true);
              }}
              onBlur={() => setSearchFocused(false)}
              placeholder="Enter your postal code"
              aria-label="Postal code"
              style={{
                flex: 1,
                border: "none",
                outline: "none",
                background: "transparent",
                fontFamily: "var(--font-serif)",
                fontWeight: 400,
                fontStyle: "italic",
                fontSize: "14px",
                color: "var(--text-primary)",
              }}
            />
          </div>
        </form>

        {/* Search error floating card */}
        {searchError && !showAutoComplete && (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: "56px",
              background: "rgba(255,255,255,0.95)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              border: searchError.includes("No data")
                ? "1px solid var(--border-default)"
                : "1px solid var(--sentiment-5-text, #C03030)",
              borderRadius: "var(--radius-md)",
              boxShadow: "var(--shadow-md)",
              padding: "12px 16px",
              zIndex: 50,
            }}
          >
            <p
              style={{
                fontFamily: "var(--font-sans, 'Inter', sans-serif)",
                fontSize: "13px",
                color: searchError.includes("No data")
                  ? "var(--text-secondary, #666)"
                  : "var(--sentiment-5-text, #C03030)",
                margin: 0,
                lineHeight: 1.4,
              }}
            >
              {searchError}
            </p>
          </div>
        )}

        {/* Autocomplete dropdown */}
        {showAutoComplete && autoCompleteResults.length > 0 && (
          <div
            role="listbox"
            aria-label="Postal code suggestions"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: "56px",
              background: "rgba(255,255,255,0.95)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              border: "1px solid var(--border-default)",
              borderRadius: "var(--radius-md)",
              boxShadow: "var(--shadow-md)",
              overflow: "hidden",
              zIndex: 50,
            }}
          >
            {autoCompleteResults.map(({ fsa, entry }) => (
              <button
                key={fsa}
                onClick={() => selectAutoComplete(fsa, entry)}
                role="option"
                type="button"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  width: "100%",
                  padding: "10px 14px",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  color: "var(--text-primary)",
                  textAlign: "left",
                  transition: "background var(--transition-fast)",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.03)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span style={{ fontWeight: 500 }}>{fsa}</span>
                <span style={{ color: "var(--text-secondary)" }}>{entry.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
