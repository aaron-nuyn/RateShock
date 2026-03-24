"use client";

import { useState, useRef, useEffect, useCallback } from "react";

// Module-level flag — entry plays once per browser session
let sessionEntryPlayed = false;

export interface EntryAnimationState {
  /** Whether this mount should play the entry animation */
  playEntry: boolean;
  /** Current phase of the entry sequence */
  phase: "loading" | "fading" | "pins" | "complete";
  /** True while the loading screen should be shown */
  showLoading: boolean;
  /** Called by LoadingScreen when it finishes fading out */
  onLoadingComplete: () => void;
  /** Layer 1 — full-viewport fade overlay */
  showFadeOverlay: boolean;
  fadeOverlayOpacity: number;
  /** Layer 2 — social proof text */
  showSocialProof: boolean;
  /** Layer 4 — pins are interactive (after cascade completes) */
  isPinsReady: boolean;
  /** Three.js calls this when pin cascade finishes */
  onEntryComplete: () => void;
}

/**
 * Manages the full 5-layer entry animation sequence.
 *
 * Timeline (ms):
 *   0–1500   Layer 1: fade overlay opacity 1→0 + map group scale 0.94→1.0
 *   200–2800 Layer 2: social proof text fade in → hold → fade out
 *   1500–5000 Layer 3: pin cascade (randomized, 40ms stagger, bounce ease)
 *   0–800    Layer 5: UI chrome slide-in
 */
export function useEntryAnimation(): EntryAnimationState {
  const shouldPlay = useRef(!sessionEntryPlayed);

  const [phase, setPhase] = useState<EntryAnimationState["phase"]>(
    shouldPlay.current ? "loading" : "complete"
  );
  const [showLoading, setShowLoading] = useState(shouldPlay.current);
  const [showFadeOverlay, setShowFadeOverlay] = useState(false);
  const [fadeOverlayOpacity, setFadeOverlayOpacity] = useState(1);
  const [showSocialProof, setShowSocialProof] = useState(false);
  const [isPinsReady, setIsPinsReady] = useState(!shouldPlay.current);

  // Called by LoadingScreen when it finishes fading out — starts the entry sequence
  const onLoadingComplete = useCallback(() => {
    setShowLoading(false);
    if (!shouldPlay.current) return;
    sessionEntryPlayed = true;
    setPhase("fading");
    setShowFadeOverlay(true);
    setShowSocialProof(true);
  }, []);

  // Entry animation timeline — runs after loading completes
  useEffect(() => {
    if (phase !== "fading") return;

    // Layer 1: fade overlay — start transition immediately, remove after complete
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setFadeOverlayOpacity(0));
    });
    const t1 = setTimeout(() => setShowFadeOverlay(false), 1600);

    // Phase transition: start pin cascade
    const t2 = setTimeout(() => setPhase("pins"), 1500);

    // Layer 2: social proof removed at 2800ms
    const t4 = setTimeout(() => setShowSocialProof(false), 2800);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t4);
    };
  }, [phase]);

  // Called by the Three.js Scene when all pin animations finish
  const onEntryComplete = useCallback(() => {
    setIsPinsReady(true);
    setPhase("complete");
  }, []);

  return {
    playEntry: shouldPlay.current,
    phase,
    showLoading,
    onLoadingComplete,
    showFadeOverlay,
    fadeOverlayOpacity,
    showSocialProof,
    isPinsReady,
    onEntryComplete,
  };
}
