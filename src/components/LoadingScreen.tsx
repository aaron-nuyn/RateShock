"use client";

import { useState, useEffect } from "react";

interface LoadingScreenProps {
  /** Minimum display time in ms */
  minDuration?: number;
  /** Called when the loading screen has fully faded out */
  onComplete: () => void;
}

/**
 * Full-viewport loading screen with pulsing "RateShock" logo
 * and a sliding loading bar. Shows for at least `minDuration` ms,
 * then fades out before handing off to the entry animation.
 */
export default function LoadingScreen({ minDuration = 500, onComplete }: LoadingScreenProps) {
  const [fading, setFading] = useState(false);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), minDuration);
    const removeTimer = setTimeout(() => {
      setRemoved(true);
      onComplete();
    }, minDuration + 400); // 400ms fade-out

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, [minDuration, onComplete]);

  if (removed) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "var(--bg-primary, #F5F5F0)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        opacity: fading ? 0 : 1,
        transition: "opacity 400ms ease-out",
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      {/* Pulsing logo */}
      <h1
        style={{
          fontFamily: "var(--font-serif, 'Newsreader', serif)",
          fontStyle: "italic",
          fontWeight: 600,
          fontSize: "28px",
          color: "var(--text-primary, #2B2B2B)",
          margin: 0,
          letterSpacing: "0.02em",
          animation: "logo-pulse 1.8s ease-in-out infinite",
        }}
      >
        RateShock
      </h1>

      {/* Loading bar */}
      <div
        style={{
          width: "120px",
          height: "2px",
          background: "rgba(0,0,0,0.06)",
          borderRadius: "1px",
          overflow: "hidden",
          marginTop: "16px",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            background: "var(--accent-primary, #3A6B90)",
            borderRadius: "1px",
            animation: "loading-bar 1.2s ease-in-out infinite",
          }}
        />
      </div>
    </div>
  );
}
