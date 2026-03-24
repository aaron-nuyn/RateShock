"use client";

import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Overlay from "@/components/Overlay";
import DetailPanel from "@/components/DetailPanel";
import PostModal from "@/components/PostModal";
import VerifyModal from "@/components/VerifyModal";
import FilterPanel, { type FilterState } from "@/components/FilterPanel";
import NeighbourhoodDrawer from "@/components/NeighbourhoodDrawer";
import ClusterDrawer from "@/components/ClusterDrawer";
import CompareCard from "@/components/CompareCard";
import EntryOverlay from "@/components/EntryOverlay";
import LoadingScreen from "@/components/LoadingScreen";
import LensOverlay from "@/components/LensOverlay";
import StoryReport from "@/components/StoryReport";
import { useReportData } from "@/hooks/useReportData";
import type { StoryPinColorMode } from "@/components/LetterLayer";
import type { Cluster } from "@/hooks/usePinClusters";
import { samplePins, type Pin } from "@/data/pins";
import { latLngToPosition } from "@/utils/geoProjection";
import { useViewport } from "@/hooks/useViewport";
import { useEntryAnimation } from "@/hooks/useEntryAnimation";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const CanadaMap = dynamic(() => import("@/components/CanadaMap"), { ssr: false });

const DRAWER_ZOOM_THRESHOLD = 8;

// ─── Filter helpers ───────────────────────────────────────────────────

function hasClaimsData(pin: Pin): boolean {
  if (pin.insuranceType === "Auto") return pin.atFaultClaims !== undefined;
  if (pin.insuranceType === "Home") return pin.homeClaims !== undefined;
  return false;
}

function isCleanRecord(pin: Pin): boolean {
  if (pin.insuranceType === "Auto") {
    return pin.atFaultClaims === 0 && (pin.minorConvictions === undefined || pin.minorConvictions === 0);
  }
  if (pin.insuranceType === "Home") {
    return pin.homeClaims === 0;
  }
  return false;
}

/**
 * "Drivers like me" filter: matches pins to the user's claims profile.
 * Falls back to clean-record filter if no user pin exists.
 */
function matchesUserProfile(pin: Pin, userPin: Pin): boolean {
  // Must match insurance type
  if (pin.insuranceType !== userPin.insuranceType) return false;
  if (!hasClaimsData(pin)) return false;

  if (userPin.insuranceType === "Auto") {
    const userClaims = userPin.atFaultClaims ?? 0;
    const pinClaims = pin.atFaultClaims ?? 0;
    if (userClaims === 0) {
      // Clean record: match clean record
      return isCleanRecord(pin);
    } else if (userClaims === 1) {
      return pinClaims === 1;
    } else {
      // 2+ claims
      return pinClaims >= 2;
    }
  }

  if (userPin.insuranceType === "Home") {
    const userClaims = userPin.homeClaims ?? 0;
    const pinClaims = pin.homeClaims ?? 0;
    if (userClaims === 0) return pinClaims === 0;
    if (userClaims === 1) return pinClaims === 1;
    return pinClaims >= 2;
  }

  return false;
}

export default function Home() {
  const vp = useViewport();
  const entry = useEntryAnimation();
  const reducedMotion = useReducedMotion();

  const [storyScrollProgress, setStoryScrollProgress] = useState(0);

  const [flyToTarget, setFlyToTarget] = useState<[number, number, number] | null>(null);
  const [selectedPin, setSelectedPin] = useState<Pin | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [currentPostalCode, setCurrentPostalCode] = useState("");

  const [userPins, setUserPins] = useState<Pin[]>([]);
  const [droppingPin, setDroppingPin] = useState<Pin | null>(null);

  // Session-scoped user pin (the first post the user submits this session)
  const [userPin, setUserPin] = useState<Pin | null>(null);

  const [filter, setFilter] = useState<FilterState>({
    colorMode: "sentiment",
    selectedProviders: new Set(),
  });

  const [mobileFilterExpanded, setMobileFilterExpanded] = useState(false);

  const [zoomDist, setZoomDist] = useState(15);

  const [comparePin, setComparePin] = useState<Pin | null>(null);
  const [showCompare, setShowCompare] = useState(false);

  // Cluster drawer state
  const [selectedCluster, setSelectedCluster] = useState<Cluster | null>(null);

  const [reportCardOpen, setReportCardOpen] = useState(false);
  const [storySlide, setStorySlide] = useState(0);
  const [storyHighlightedProvince, setStoryHighlightedProvince] = useState<string | null>(null);

  // ─── Lens state ──────────────────────────────────────────────────────
  const [lensActive, setLensActive] = useState(false);
  const [lensToggled, setLensToggled] = useState(false);
  const [lensHeld, setLensHeld] = useState(false);
  const [lensScreenX, setLensScreenX] = useState(0);
  const [lensScreenY, setLensScreenY] = useState(0);
  const [lensInsideIds, setLensInsideIds] = useState<Set<string>>(new Set());
  const [lensFilterActive, setLensFilterActive] = useState(false);
  const lensAnimRef = useRef<number>(0);
  const lensTargetX = useRef(0);
  const lensTargetY = useRef(0);

  const LENS_SIZE = vp.isMobile ? 210 : 260;
  const LENS_RADIUS = LENS_SIZE / 2;
  const LENS_Y_OFFSET = vp.isMobile ? 0 : -40;

  // Combine toggle + hold
  useEffect(() => {
    setLensActive(lensToggled || lensHeld);
  }, [lensToggled, lensHeld]);

  // Keyboard: L to hold, Escape to deactivate
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "l" || e.key === "L") {
        if (!e.repeat) setLensHeld(true);
      }
      if (e.key === "Escape" && lensActive) {
        setLensToggled(false);
        setLensHeld(false);
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.key === "l" || e.key === "L") {
        setLensHeld(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [lensActive]);

  // Mouse/touch tracking for lens position
  useEffect(() => {
    if (!lensActive) return;

    function onMouseMove(e: MouseEvent) {
      lensTargetX.current = e.clientX;
      lensTargetY.current = e.clientY + LENS_Y_OFFSET;
    }
    function onTouchMove(e: TouchEvent) {
      if (e.touches.length === 1) {
        lensTargetX.current = e.touches[0].clientX;
        lensTargetY.current = e.touches[0].clientY;
      }
    }

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("touchmove", onTouchMove, { passive: true });

    function animate() {
      setLensScreenX((prev) => prev + (lensTargetX.current - prev) * 0.4);
      setLensScreenY((prev) => prev + (lensTargetY.current - prev) * 0.4);
      lensAnimRef.current = requestAnimationFrame(animate);
    }
    lensAnimRef.current = requestAnimationFrame(animate);

    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("touchmove", onTouchMove);
      cancelAnimationFrame(lensAnimRef.current);
    };
  }, [lensActive, LENS_Y_OFFSET]);

  // Reset filter when lens deactivates
  useEffect(() => {
    if (!lensActive) {
      setLensFilterActive(false);
      setLensInsideIds(new Set());
    }
  }, [lensActive]);

  const allPins = useMemo(() => [...samplePins, ...userPins], [userPins]);

  // ─── Lens-filtered pins ─────────────────────────────────────────────
  const allInsidePins = useMemo(() => {
    if (!lensActive || lensInsideIds.size === 0) return [];
    const hasProvFilter = filter.selectedProviders.size > 0;
    return allPins.filter((p) => {
      if (!lensInsideIds.has(p.id)) return false;
      if (hasProvFilter && !filter.selectedProviders.has(p.provider)) return false;
      return true;
    });
  }, [lensActive, lensInsideIds, allPins, filter.selectedProviders]);

  const insidePins = useMemo(() => {
    if (!lensFilterActive) return allInsidePins;
    // "Drivers like me" if user has posted, else "Clean record only"
    if (userPin) {
      return allInsidePins.filter((p) => matchesUserProfile(p, userPin));
    }
    return allInsidePins.filter((p) => hasClaimsData(p) && isCleanRecord(p));
  }, [allInsidePins, lensFilterActive, userPin]);

  // IDs of pins that pass the filter (for LetterLayer dimming)
  const lensCleanIds = useMemo(() => {
    if (!lensFilterActive) return lensInsideIds;
    return new Set(insidePins.map((p) => p.id));
  }, [lensFilterActive, insidePins, lensInsideIds]);

  const handleFlyTo = useCallback((target: [number, number, number]) => {
    setFlyToTarget(target);
  }, []);

  const handlePinClick = useCallback((pin: Pin) => {
    if (lensActive) return;
    setSelectedPin(pin);
  }, [lensActive]);

  const handleClosePanel = useCallback(() => {
    setSelectedPin(null);
  }, []);

  const handleClusterClick = useCallback((cluster: Cluster) => {
    setSelectedCluster(cluster);
  }, []);

  const handleCloseClusterDrawer = useCallback(() => {
    setSelectedCluster(null);
  }, []);

  const handleNewPin = useCallback((pin: Pin) => {
    const pos = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
    setFlyToTarget(pos);
    setDroppingPin(pin);
    setCurrentPostalCode(pin.postalCode);
    // Track the user's first pin for session context
    setUserPin((prev) => prev ?? pin);
  }, []);

  const handleDropComplete = useCallback(() => {
    if (droppingPin) {
      setUserPins((prev) => [...prev, droppingPin]);
      setComparePin(droppingPin);
      setShowCompare(true);
      setDroppingPin(null);
    }
  }, [droppingPin]);

  const handleZoomChange = useCallback((dist: number) => {
    setZoomDist(dist);
  }, []);

  const handleLensToggle = useCallback(() => {
    setLensToggled((v) => !v);
  }, []);

  const handleLensInsideChange = useCallback((ids: Set<string>) => {
    setLensInsideIds(ids);
  }, []);

  const handleLensFilterToggle = useCallback(() => {
    setLensFilterActive((v) => !v);
  }, []);

  const showDrawer = zoomDist < DRAWER_ZOOM_THRESHOLD && currentPostalCode.length >= 3;

  // ─── Story mode: compute map state from active slide ────────────────
  const reportData = useReportData(allPins);

  function sentimentFor(pct: number): number {
    if (pct < 8) return 1;
    if (pct < 15) return 2;
    if (pct < 25) return 3;
    if (pct < 35) return 4;
    return 5;
  }

  const SENT_FILL_HEX: Record<number, string> = {
    1: "#4AADA1", 2: "#8BBF6A", 3: "#D4A843", 4: "#D97A3E", 5: "#E05252",
  };

  // Province colors per slide
  const storyProvinceColors = useMemo((): Record<string, string> | undefined => {
    if (!reportCardOpen) return undefined;
    if (storySlide === 0) {
      // Neutral — all provinces same muted color
      const colors: Record<string, string> = {};
      reportData.provinces.forEach((p) => { colors[p.code] = "#EDEAE5"; });
      return colors;
    }
    if (storySlide === 1) {
      // Uniform national median sentiment color
      const natSent = sentimentFor(reportData.nationalMedian);
      const hex = SENT_FILL_HEX[natSent];
      const colors: Record<string, string> = {};
      reportData.provinces.forEach((p) => { colors[p.code] = hex; });
      return colors;
    }
    if (storySlide === 2) {
      // Per-province sentiment choropleth
      const colors: Record<string, string> = {};
      reportData.provinces.forEach((p) => {
        const s = sentimentFor(p.median);
        colors[p.code] = SENT_FILL_HEX[s];
      });
      return colors;
    }
    // Slides 3-5: neutral provinces
    if (storySlide >= 3 && storySlide <= 5) {
      const colors: Record<string, string> = {};
      reportData.provinces.forEach((p) => { colors[p.code] = "#EDEAE5"; });
      return colors;
    }
    // Slide 6: back to normal (no override)
    return undefined;
  }, [reportCardOpen, storySlide, reportData]);

  // Pin color mode per slide
  const storyPinColorMode = useMemo((): StoryPinColorMode => {
    if (!reportCardOpen) return null;
    if (storySlide <= 2) return null; // pins hidden or normal
    if (storySlide === 3) return "provider";
    if (storySlide === 4) return "clean-split";
    if (storySlide === 5) return "action";
    return "sentiment"; // slide 6: back to normal
  }, [reportCardOpen, storySlide]);

  // Pin opacity per slide
  const storyPinOpacity = useMemo((): number => {
    if (!reportCardOpen) return 1;
    if (storySlide <= 1) return 0; // pins hidden
    if (storySlide === 2) return 0; // choropleth only, no pins
    return 1; // slides 3-6: pins visible
  }, [reportCardOpen, storySlide]);

  // Handle report open/close
  const handleReportOpen = useCallback(() => {
    setReportCardOpen(true);
    setStorySlide(0);
    setStoryHighlightedProvince(null);
  }, []);

  const handleReportClose = useCallback(() => {
    setReportCardOpen(false);
    setStorySlide(0);
    setStoryHighlightedProvince(null);
  }, []);

  const handleStorySlideChange = useCallback((slide: number) => {
    setStorySlide(slide);
    // Clear province highlight when leaving slide 2
    if (slide !== 2) setStoryHighlightedProvince(null);
  }, []);

  // Deep link: #report opens the report
  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    if (hash === "#report" || hash === "#report-clean-record") {
      // Wait for entry animation to complete
      const t = setTimeout(() => handleReportOpen(), 2000);
      return () => clearTimeout(t);
    }
  }, [handleReportOpen]);

  // Accessibility announcer (item 13)
  const [announcement, setAnnouncement] = useState("");
  const announce = useCallback((msg: string) => {
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(msg));
  }, []);

  // Announce key events
  useEffect(() => {
    if (selectedCluster) announce(`Cluster drawer opened: ${selectedCluster.pins.length} posts`);
  }, [selectedCluster, announce]);

  useEffect(() => {
    if (selectedPin) announce(`Viewing post from ${selectedPin.provider}`);
  }, [selectedPin, announce]);

  return (
    <main id="main-content" className="relative w-full h-screen paper-noise" style={{ background: "var(--bg-primary)" }}>
      {/* Accessibility live region */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {/* Loading screen — shows on first paint, min 500ms */}
      {entry.showLoading && (
        <LoadingScreen onComplete={entry.onLoadingComplete} />
      )}

      <CanadaMap
        flyToTarget={flyToTarget}
        onCameraArrived={() => {}}
        onPinClick={handlePinClick}
        userPins={userPins}
        droppingPin={droppingPin}
        onDropComplete={handleDropComplete}
        filter={filter}
        onZoomChange={handleZoomChange}
        playEntry={entry.playEntry}
        onEntryComplete={entry.onEntryComplete}
        isMobile={vp.isMobile}
        isTouchDevice={vp.isTouchDevice}
        lensActive={lensActive}
        lensScreenX={lensScreenX}
        lensScreenY={lensScreenY}
        lensRadiusPx={LENS_RADIUS}
        lensThrottleMs={vp.isMobile ? 150 : 100}
        onLensInsideChange={handleLensInsideChange}
        lensInsideIds={lensInsideIds}
        lensCleanIds={lensCleanIds}
        cleanRecordOnly={lensFilterActive}
        storyActive={reportCardOpen}
        storySlide={storySlide}
        storyHighlightedProvince={storyHighlightedProvince}
        storyProvinceColors={storyProvinceColors}
        storyPinColorMode={storyPinColorMode}
        storyPinOpacity={storyPinOpacity}
        reducedMotion={reducedMotion}
        storyScrollProgress={storyScrollProgress}
        onClusterClick={handleClusterClick}
      />

      {/* Layer 1 — Fade overlay: z-50, above canvas, below UI */}
      {entry.showFadeOverlay && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "var(--bg-primary)",
            pointerEvents: "none",
            opacity: entry.fadeOverlayOpacity,
            transition: "opacity 1500ms ease-out",
          }}
        />
      )}

      {/* Layer 2 — Social proof text: z-55, above fade overlay */}
      {entry.showSocialProof && (
        <EntryOverlay active={entry.playEntry} isMobile={vp.isMobile} />
      )}

      {/* Lens overlay — hidden during story mode */}
      {!reportCardOpen && (
        <LensOverlay
          active={lensActive}
          screenX={lensScreenX}
          screenY={lensScreenY}
          insidePins={insidePins}
          allInsidePins={allInsidePins}
          filterActive={lensFilterActive}
          onFilterToggle={handleLensFilterToggle}
          userPin={userPin}
          isMobile={vp.isMobile}
        />
      )}

      {/* UI chrome — hidden during story mode */}
      {!reportCardOpen && (
        <>
          <Overlay
            onFlyTo={handleFlyTo}
            onPostClick={() => setPostModalOpen(true)}
            onVerifyClick={() => setVerifyModalOpen(true)}
            currentPostalCode={currentPostalCode}
            onPostalCodeChange={setCurrentPostalCode}
            entryComplete={entry.phase === "complete"}
            playEntry={entry.playEntry}
            isMobile={vp.isMobile}
            isTablet={vp.isTablet}
            onFilterClick={() => setMobileFilterExpanded((v) => !v)}
            lensActive={lensActive}
            onLensToggle={handleLensToggle}
            onReportCardClick={handleReportOpen}
            reducedMotion={reducedMotion}
          />

          <FilterPanel
            allPins={allPins}
            filter={filter}
            onChange={setFilter}
            isMobile={vp.isMobile}
            mobileExpanded={mobileFilterExpanded}
            onMobileClose={() => setMobileFilterExpanded(false)}
          />

          <NeighbourhoodDrawer
            fsa={currentPostalCode}
            allPins={allPins}
            visible={showDrawer}
            onPinClick={handlePinClick}
          />
        </>
      )}

      {/* Cluster detail drawer — opens on cluster badge tap */}
      <ClusterDrawer
        cluster={selectedCluster}
        onClose={handleCloseClusterDrawer}
        isMobile={vp.isMobile}
        isTablet={vp.isTablet}
      />

      {/* Individual pin detail — for direct map letter taps only */}
      <DetailPanel pin={selectedPin} onClose={handleClosePanel} isMobile={vp.isMobile} />
      <PostModal
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        initialPostalCode={currentPostalCode}
        onSubmit={handleNewPin}
        isMobile={vp.isMobile}
      />
      <VerifyModal
        open={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        initialPostalCode={currentPostalCode}
        onSubmit={handleNewPin}
        isMobile={vp.isMobile}
      />

      <CompareCard
        pin={comparePin}
        allPins={allPins}
        visible={showCompare}
        onDismiss={() => setShowCompare(false)}
      />

      {/* Demo mode indicator — bottom-left, hidden during Report Card */}
      {!reportCardOpen && (
        <div
          style={{
            position: "fixed",
            bottom: "8px",
            left: "8px",
            zIndex: 5,
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "9px",
            color: "var(--text-muted, rgba(0,0,0,0.25))",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          Demo
        </div>
      )}

      {/* Story Report — scroll-driven overlay on top of the map */}
      <StoryReport
        open={reportCardOpen}
        onClose={handleReportClose}
        allPins={allPins}
        isMobile={vp.isMobile}
        isTablet={vp.isTablet}
        onSlideChange={handleStorySlideChange}
        onHighlightProvince={setStoryHighlightedProvince}
        onPostClick={() => setPostModalOpen(true)}
        onScrollProgress={setStoryScrollProgress}
      />
    </main>
  );
}
