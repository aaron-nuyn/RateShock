"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type { Pin } from "@/data/pins";
import { useReportData, type ProvinceData } from "@/hooks/useReportData";
import { SENTIMENT_COLORS } from "@/data/pins";
import { useReducedMotion } from "@/hooks/useReducedMotion";

// ─── Helpers ─────────────────────────────────────────────────────────

const SLIDE_COUNT = 7;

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


/** Animated counter — re-counts on trigger change */
function useCountUp(target: number, duration: number, trigger: boolean, rm: boolean): number {
  const [val, setVal] = useState(0);
  const triggerRef = useRef(trigger);
  useEffect(() => {
    if (!trigger) { setVal(0); return; }
    if (rm) { setVal(target); return; }
    // Re-count from 0 each time trigger becomes true
    setVal(0);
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

// ─── Frosted glass slide wrapper ─────────────────────────────────────

function SlidePanel({
  children,
  visible,
  isMobile,
  rm,
  style,
}: {
  children: React.ReactNode;
  visible: boolean;
  isMobile: boolean;
  rm: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        maxWidth: "480px",
        width: "100%",
        padding: isMobile ? "24px" : "32px",
        background: "rgba(245, 245, 240, 0.75)",
        backdropFilter: "blur(20px) saturate(1.1)",
        WebkitBackdropFilter: "blur(20px) saturate(1.1)",
        borderRadius: "var(--radius-xl)",
        boxShadow: "var(--shadow-lg)",
        pointerEvents: "auto",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(16px)",
        transition: rm ? "none" : "opacity 400ms ease-out, transform 400ms ease-out",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

// ─── Slide 0: Title ──────────────────────────────────────────────────

function Slide0Content({
  totalPosts,
  isMobile,
  rm,
  visible,
}: {
  totalPosts: number;
  isMobile: boolean;
  rm: boolean;
  visible: boolean;
}) {
  return (
    <SlidePanel visible={visible} isMobile={isMobile} rm={rm}>
      <div style={{
        fontFamily: "var(--font-sans)", fontSize: "11px", textTransform: "uppercase",
        color: "var(--text-tertiary)", letterSpacing: "0.08em", fontWeight: 500,
      }}>
        2026 Report
      </div>
      <h2 style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
        fontSize: isMobile ? "24px" : "32px", color: "var(--text-primary)",
        lineHeight: 1.2, margin: "8px 0 0",
      }}>
        How Canada&apos;s insurance renewals really look
      </h2>
      <p style={{
        fontFamily: "var(--font-serif)", fontSize: isMobile ? "14px" : "15px",
        color: "var(--text-secondary)", margin: "12px 0 0", lineHeight: 1.5,
      }}>
        Based on {totalPosts.toLocaleString()} submissions across every province and territory.
      </p>
      {/* Scroll indicator */}
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        marginTop: "32px", gap: "6px",
      }}>
        <svg
          width="16" height="16" viewBox="0 0 16 16" fill="none"
          style={{
            animation: rm ? "none" : "bounceDown 2s ease-in-out infinite",
            color: "var(--text-tertiary)",
          }}
        >
          <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span style={{
          fontFamily: "var(--font-serif)", fontSize: "11px", color: "var(--text-tertiary)",
        }}>
          Scroll to explore
        </span>
      </div>
      <style>{`
        @keyframes bounceDown {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(6px); }
        }
      `}</style>
    </SlidePanel>
  );
}

// ─── Slide 1: National Median ────────────────────────────────────────

function Slide1Content({
  nationalMedian,
  isMobile,
  rm,
  visible,
}: {
  nationalMedian: number;
  isMobile: boolean;
  rm: boolean;
  visible: boolean;
}) {
  const animVal = useCountUp(nationalMedian, 1000, visible, rm);
  const sent = sentimentFor(rm ? nationalMedian : animVal);

  return (
    <SlidePanel visible={visible} isMobile={isMobile} rm={rm}>
      <div style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
        fontSize: isMobile ? "56px" : "72px", color: SENT_TEXT[sent],
        lineHeight: 1,
      }}>
        +{animVal}%
      </div>
      <div style={{
        fontFamily: "var(--font-serif)", fontSize: "16px",
        color: "var(--text-secondary)", marginTop: "4px",
      }}>
        national median increase
      </div>
      <p style={{
        fontFamily: "var(--font-serif)", fontSize: "15px",
        color: "var(--text-tertiary)", marginTop: "16px", lineHeight: 1.5,
      }}>
        That&apos;s the typical renewal experience across Canada this year.
      </p>
    </SlidePanel>
  );
}

// ─── Slide 2: Province Rankings ──────────────────────────────────────

function Slide2Content({
  provinces,
  isMobile,
  rm,
  visible,
  highlightedProvince,
  onHighlightProvince,
}: {
  provinces: ProvinceData[];
  isMobile: boolean;
  rm: boolean;
  visible: boolean;
  highlightedProvince: string | null;
  onHighlightProvince: (code: string | null) => void;
}) {
  return (
    <SlidePanel visible={visible} isMobile={isMobile} rm={rm}>
      <h3 style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
        fontSize: isMobile ? "20px" : "24px", color: "var(--text-primary)",
        margin: 0, lineHeight: 1.3,
      }}>
        But some provinces feel it more than others.
      </h3>
      <div style={{ marginTop: "20px" }}>
        {provinces.map((prov) => {
          const sent = sentimentFor(prov.median);
          const isHighlighted = highlightedProvince === prov.code;
          return (
            <div
              key={prov.code}
              onMouseEnter={() => onHighlightProvince(prov.code)}
              onMouseLeave={() => onHighlightProvince(null)}
              onClick={() => onHighlightProvince(isHighlighted ? null : prov.code)}
              style={{
                display: "flex", alignItems: "center", gap: "8px",
                height: isMobile && typeof window !== "undefined" && window.innerWidth < 360 ? "26px" : "28px",
                cursor: "pointer",
                paddingLeft: isHighlighted ? "11px" : "0",
                borderLeft: isHighlighted ? `3px solid ${SENT_FILL[sent]}` : "3px solid transparent",
                transition: rm ? "none" : "padding-left 200ms ease, border-color 200ms ease",
              }}
            >
              <span style={{
                fontFamily: "var(--font-sans)", fontSize: "12px", fontWeight: 500,
                color: "var(--text-secondary)", width: "28px", flexShrink: 0,
              }}>
                {prov.code}
              </span>
              <span style={{
                fontFamily: "var(--font-serif)", fontStyle: "italic",
                fontSize: isMobile && typeof window !== "undefined" && window.innerWidth < 360 ? "14px" : "16px",
                color: SENT_TEXT[sent],
              }}>
                +{prov.median}%
              </span>
              {prov.isPublic && (
                <span style={{
                  fontFamily: "var(--font-sans)", fontSize: "9px", fontWeight: 600,
                  textTransform: "uppercase", color: "var(--accent-verified)",
                  letterSpacing: "0.04em",
                }}>
                  Public
                </span>
              )}
            </div>
          );
        })}
      </div>
    </SlidePanel>
  );
}

// ─── Slide 3: Provider Breakdown ─────────────────────────────────────

function Slide3Content({
  providers,
  isMobile,
  rm,
  visible,
}: {
  providers: { name: string; nationalMedian: number }[];
  isMobile: boolean;
  rm: boolean;
  visible: boolean;
}) {
  // Gap calculation
  const maxMed = providers.length > 0 ? providers[0].nationalMedian : 0;
  const minMed = providers.length > 0 ? providers[providers.length - 1].nationalMedian : 0;
  const gap = maxMed - minMed;

  return (
    <SlidePanel visible={visible} isMobile={isMobile} rm={rm}>
      <h3 style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
        fontSize: isMobile ? "20px" : "24px", color: "var(--text-primary)",
        margin: 0, lineHeight: 1.3,
      }}>
        Your provider matters.
      </h3>
      <div style={{ marginTop: "20px" }}>
        {providers.slice(0, 6).map((prov) => {
          const sent = sentimentFor(prov.nationalMedian);
          return (
            <div key={prov.name} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              height: "28px",
            }}>
              <span style={{
                fontFamily: "var(--font-serif)", fontSize: "14px",
                color: "var(--text-primary)",
              }}>
                {prov.name}
              </span>
              <span style={{
                fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "16px",
                color: SENT_TEXT[sent],
              }}>
                +{prov.nationalMedian}%
              </span>
            </div>
          );
        })}
      </div>
      {gap > 0 && (
        <p style={{
          fontFamily: "var(--font-serif)", fontSize: "14px",
          color: "var(--text-tertiary)", marginTop: "12px", lineHeight: 1.5,
        }}>
          The gap between the most and least expensive provider is {gap} percentage points.
        </p>
      )}
    </SlidePanel>
  );
}

// ─── Slide 4: Clean Record ───────────────────────────────────────────

function Slide4Content({
  cleanMedian,
  claimsMedian,
  isMobile,
  rm,
  visible,
}: {
  cleanMedian: number;
  claimsMedian: number;
  isMobile: boolean;
  rm: boolean;
  visible: boolean;
}) {
  const cleanAnim = useCountUp(cleanMedian, 1000, visible, rm);
  const claimsAnim = useCountUp(claimsMedian, 1000, visible, rm);

  return (
    <SlidePanel visible={visible} isMobile={isMobile} rm={rm}>
      <div>
        <div style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
          fontSize: isMobile ? "40px" : "48px", color: "var(--sentiment-1-text)",
          lineHeight: 1,
        }}>
          +{cleanAnim}%
        </div>
        <div style={{
          fontFamily: "var(--font-serif)", fontSize: "13px",
          color: "var(--text-tertiary)", marginTop: "2px",
        }}>
          clean record drivers
        </div>
      </div>
      <div style={{ height: "16px" }} />
      <div>
        <div style={{
          fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
          fontSize: isMobile ? "40px" : "48px", color: "var(--sentiment-4-text)",
          lineHeight: 1,
        }}>
          +{claimsAnim}%
        </div>
        <div style={{
          fontFamily: "var(--font-serif)", fontSize: "13px",
          color: "var(--text-tertiary)", marginTop: "2px",
        }}>
          drivers with claims
        </div>
      </div>
      <p style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic",
        fontSize: isMobile ? "15px" : "16px",
        color: "var(--text-primary)", marginTop: "20px", lineHeight: 1.5,
      }}>
        Even with a perfect record, most Canadians are seeing double-digit increases.
      </p>
    </SlidePanel>
  );
}

// ─── Slide 5: What People Are Doing ──────────────────────────────────

function Slide5Content({
  actions,
  medianSavings,
  isMobile,
  rm,
  visible,
}: {
  actions: { staying: number; considering: number; shopping: number; switched: number };
  medianSavings: number | null;
  isMobile: boolean;
  rm: boolean;
  visible: boolean;
}) {
  const items = [
    { label: `${actions.staying}% staying put`, color: "#AAAAAA" },
    { label: `${actions.considering}% considering switching`, color: "#D4A843" },
    { label: `${actions.shopping}% actively shopping`, color: "#D97A3E" },
    { label: `${actions.switched}% already switched`, color: "var(--accent-verified)", textColor: "var(--accent-verified)" },
  ];

  return (
    <SlidePanel visible={visible} isMobile={isMobile} rm={rm}>
      <h3 style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
        fontSize: isMobile ? "20px" : "24px", color: "var(--text-primary)",
        margin: 0, lineHeight: 1.3,
      }}>
        What people are doing about it
      </h3>
      <div style={{ marginTop: "20px" }}>
        {items.map((item) => (
          <div key={item.label} style={{
            display: "flex", alignItems: "center", gap: "10px", height: "32px",
          }}>
            <span style={{
              width: "8px", height: "8px", borderRadius: "50%",
              background: item.color, flexShrink: 0,
            }} />
            <span style={{
              fontFamily: "var(--font-serif)", fontSize: "15px",
              color: item.textColor ?? "var(--text-secondary)",
            }}>
              {item.label}
            </span>
          </div>
        ))}
      </div>
      {medianSavings && (
        <div style={{
          display: "flex", alignItems: "center", gap: "6px",
          marginTop: "16px",
        }}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
            <path d="M3 8L6.5 11.5L13 4.5" stroke="var(--accent-verified)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{
            fontFamily: "var(--font-serif)", fontSize: "14px",
            color: "var(--accent-verified)",
          }}>
            Median savings for switchers: ${medianSavings}/year
          </span>
        </div>
      )}
    </SlidePanel>
  );
}

// ─── Slide 6: Call to Action ─────────────────────────────────────────

function Slide6Content({
  isMobile,
  rm,
  visible,
  onPostClick,
  onClose,
}: {
  isMobile: boolean;
  rm: boolean;
  visible: boolean;
  onPostClick: () => void;
  onClose: () => void;
}) {
  return (
    <SlidePanel visible={visible} isMobile={isMobile} rm={rm}>
      <h3 style={{
        fontFamily: "var(--font-serif)", fontStyle: "italic", fontWeight: 500,
        fontSize: isMobile ? "22px" : "28px", color: "var(--text-primary)",
        margin: 0, lineHeight: 1.3,
      }}>
        Where do you stand?
      </h3>
      <p style={{
        fontFamily: "var(--font-serif)", fontSize: isMobile ? "14px" : "15px",
        color: "var(--text-secondary)", marginTop: "8px", lineHeight: 1.5,
      }}>
        Share your renewal and see how your area compares.
      </p>
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        gap: "10px", marginTop: "24px", maxWidth: "280px", margin: "24px auto 0",
      }}>
        <button
          onClick={onPostClick}
          style={{
            fontFamily: "var(--font-sans)", fontWeight: 500, fontSize: "15px",
            color: "var(--text-on-accent)", background: "var(--accent-primary)",
            border: "none", borderRadius: "var(--radius-pill)",
            height: "48px", width: "100%", cursor: "pointer",
            transition: "background var(--transition-normal)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--accent-primary-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "var(--accent-primary)")}
        >
          Share your renewal
        </button>
        <button
          onClick={onClose}
          style={{
            fontFamily: "var(--font-sans)", fontWeight: 500, fontSize: "15px",
            color: "var(--text-primary)", background: "var(--bg-card)",
            border: "1px solid var(--border-input)", borderRadius: "var(--radius-pill)",
            height: "48px", width: "100%", cursor: "pointer",
            transition: "background var(--transition-normal)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-card-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "var(--bg-card)")}
        >
          Keep exploring
        </button>
      </div>
    </SlidePanel>
  );
}

// ─── Progress Dots ───────────────────────────────────────────────────

function ProgressDots({
  activeSlide,
  isMobile,
  visible,
  scrollRef,
}: {
  activeSlide: number;
  isMobile: boolean;
  visible: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const dotSize = isMobile ? 5 : 6;
  const gap = 12;

  const scrollToSlide = useCallback(
    (index: number) => {
      if (!scrollRef.current) return;
      scrollRef.current.scrollTo({
        top: index * window.innerHeight,
        behavior: "smooth",
      });
    },
    [scrollRef]
  );

  return (
    <div
      style={{
        position: "fixed",
        right: isMobile ? "10px" : "16px",
        top: "50%",
        transform: "translateY(-50%)",
        display: "flex",
        flexDirection: "column",
        gap: `${gap}px`,
        zIndex: 55,
        opacity: visible ? 1 : 0,
        transition: "opacity 300ms ease",
      }}
    >
      {Array.from({ length: SLIDE_COUNT }, (_, i) => (
        <button
          key={i}
          onClick={() => scrollToSlide(i)}
          aria-label={`Go to slide ${i + 1}`}
          style={{
            width: isMobile ? "44px" : "24px",
            height: isMobile ? "44px" : "24px",
            padding: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: isMobile ? "flex-end" : "center",
            paddingRight: isMobile ? "10px" : 0,
            background: "transparent",
            border: "none",
            cursor: "pointer",
          }}
        >
          <span
            style={{
              width: `${dotSize}px`,
              height: `${dotSize}px`,
              borderRadius: "50%",
              background: i === activeSlide ? "var(--accent-primary)" : "transparent",
              border: i === activeSlide ? "none" : "1.5px solid var(--border-input)",
              transition: "background 200ms ease, border 200ms ease",
            }}
          />
        </button>
      ))}
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────

interface StoryReportProps {
  open: boolean;
  onClose: () => void;
  allPins: Pin[];
  isMobile: boolean;
  isTablet: boolean;
  onSlideChange: (slide: number) => void;
  onHighlightProvince: (code: string | null) => void;
  onPostClick: () => void;
  onScrollProgress?: (progress: number) => void;
}

export default function StoryReport({
  open,
  onClose,
  allPins,
  isMobile,
  isTablet,
  onSlideChange,
  onHighlightProvince,
  onPostClick,
  onScrollProgress,
}: StoryReportProps) {
  const data = useReportData(allPins);
  const rm = useReducedMotion();

  const scrollRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Visibility and entrance state
  const [mounted, setMounted] = useState(false);
  const [containerVisible, setContainerVisible] = useState(false);
  const [dotsVisible, setDotsVisible] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [highlightedProvince, setHighlightedProvince] = useState<string | null>(null);

  // Mount/unmount with animation
  useEffect(() => {
    if (open) {
      setMounted(true);
      setActiveSlide(0);
      // Staggered entrance
      const t1 = setTimeout(() => setContainerVisible(true), rm ? 0 : 200);
      const t2 = setTimeout(() => setDotsVisible(true), rm ? 0 : 600);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    } else {
      setContainerVisible(false);
      setDotsVisible(false);
      const t = setTimeout(() => setMounted(false), 400);
      return () => clearTimeout(t);
    }
  }, [open, rm]);

  // Reset scroll position when opening
  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [open]);

  // IntersectionObserver for active slide detection
  useEffect(() => {
    if (!mounted) return;
    const observers: IntersectionObserver[] = [];

    slideRefs.current.forEach((el, i) => {
      if (!el) return;
      const obs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setActiveSlide(i);
            onSlideChange(i);
          }
        },
        { root: scrollRef.current, threshold: 0.5 }
      );
      obs.observe(el);
      observers.push(obs);
    });

    return () => observers.forEach((obs) => obs.disconnect());
  }, [mounted, onSlideChange]);

  // Scroll progress for contour ring breathing
  useEffect(() => {
    if (!mounted || !onScrollProgress) return;
    const el = scrollRef.current;
    if (!el) return;
    function handleScroll() {
      const vh = window.innerHeight;
      const scrollTop = el!.scrollTop;
      // Compute progress within the active slide (0→1)
      const slideProgress = (scrollTop % vh) / vh;
      onScrollProgress!(slideProgress);
    }
    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => el.removeEventListener("scroll", handleScroll);
  }, [mounted, onScrollProgress]);

  // Keyboard navigation
  useEffect(() => {
    if (!mounted) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "ArrowDown" || e.key === " ") {
        e.preventDefault();
        const next = Math.min(activeSlide + 1, SLIDE_COUNT - 1);
        scrollRef.current?.scrollTo({ top: next * window.innerHeight, behavior: "smooth" });
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = Math.max(activeSlide - 1, 0);
        scrollRef.current?.scrollTo({ top: prev * window.innerHeight, behavior: "smooth" });
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mounted, activeSlide, onClose]);

  // Deep link support: check hash on mount
  useEffect(() => {
    if (!open) return;
    const hash = window.location.hash;
    if (hash === "#report-clean-record") {
      setTimeout(() => {
        scrollRef.current?.scrollTo({ top: 4 * window.innerHeight, behavior: "smooth" });
      }, 800);
    }
  }, [open]);

  // Province highlight pass-through
  const handleHighlightProvince = useCallback(
    (code: string | null) => {
      setHighlightedProvince(code);
      onHighlightProvince(code);
    },
    [onHighlightProvince]
  );

  // Close with exit animation
  const handleClose = useCallback(() => {
    setContainerVisible(false);
    setDotsVisible(false);
    // Let map transitions play, then unmount
    setTimeout(() => onClose(), rm ? 0 : 400);
  }, [onClose, rm]);

  if (!mounted) return null;

  return (
    <>
      {/* Scroll container */}
      <div
        ref={scrollRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          scrollSnapType: "y mandatory",
          zIndex: 50,
          opacity: containerVisible ? 1 : 0,
          transition: rm ? "none" : "opacity 400ms ease-out",
        }}
      >
        {/* Slides */}
        {Array.from({ length: SLIDE_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(el) => { slideRefs.current[i] = el; }}
            style={{
              height: "100vh",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: isMobile ? "0 24px" : "0 32px",
              pointerEvents: "none",
              scrollSnapAlign: "center",
            }}
          >
            {i === 0 && (
              <Slide0Content
                totalPosts={data.totalPosts}
                isMobile={isMobile}
                rm={rm}
                visible={containerVisible && activeSlide === 0}
              />
            )}
            {i === 1 && (
              <Slide1Content
                nationalMedian={data.nationalMedian}
                isMobile={isMobile}
                rm={rm}
                visible={activeSlide === 1}
              />
            )}
            {i === 2 && (
              <Slide2Content
                provinces={data.provinces}
                isMobile={isMobile}
                rm={rm}
                visible={activeSlide === 2}
                highlightedProvince={highlightedProvince}
                onHighlightProvince={handleHighlightProvince}
              />
            )}
            {i === 3 && (
              <Slide3Content
                providers={data.providers}
                isMobile={isMobile}
                rm={rm}
                visible={activeSlide === 3}
              />
            )}
            {i === 4 && (
              <Slide4Content
                cleanMedian={data.cleanRecord.median}
                claimsMedian={data.cleanRecord.withClaimsMedian}
                isMobile={isMobile}
                rm={rm}
                visible={activeSlide === 4}
              />
            )}
            {i === 5 && (
              <Slide5Content
                actions={data.actions}
                medianSavings={data.switchOutcome.medianSavings}
                isMobile={isMobile}
                rm={rm}
                visible={activeSlide === 5}
              />
            )}
            {i === 6 && (
              <Slide6Content
                isMobile={isMobile}
                rm={rm}
                visible={activeSlide === 6}
                onPostClick={onPostClick}
                onClose={handleClose}
              />
            )}
          </div>
        ))}
        {/* Bottom spacer — just enough so scroll-snap can lock the last slide centered */}
        <div style={{ height: "1px" }} />
      </div>

      {/* Progress dots */}
      <ProgressDots
        activeSlide={activeSlide}
        isMobile={isMobile}
        visible={dotsVisible}
        scrollRef={scrollRef}
      />

      {/* Close button */}
      <button
        onClick={handleClose}
        aria-label="Close report"
        style={{
          position: "fixed",
          top: isMobile ? "64px" : "24px",
          right: isMobile ? "16px" : "24px",
          width: "36px",
          height: "36px",
          borderRadius: "50%",
          background: "var(--bg-surface)",
          border: "1px solid var(--border-default)",
          boxShadow: "var(--shadow-sm)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 55,
          opacity: dotsVisible ? 1 : 0,
          transition: rm ? "none" : "opacity 300ms ease",
          pointerEvents: dotsVisible ? "auto" : "none",
        }}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <path d="M4 4L12 12M12 4L4 12" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {/* Frosted glass fallback */}
      <style>{`
        @supports not (backdrop-filter: blur(1px)) {
          .slide-text-block { background: rgba(245, 245, 240, 0.92) !important; }
        }
      `}</style>
    </>
  );
}
