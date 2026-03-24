"use client";

import { useEffect, useState } from "react";

interface EntryOverlayProps {
  active: boolean;
  isMobile?: boolean;
}

// Timeline (ms):
// 200–600   top line fades in (400ms)
// 400–800   bottom line fades in (400ms)
// hold until 2000
// 2000–2600 both fade out (600ms)
// 2800      remove from DOM

export default function EntryOverlay({ active, isMobile = false }: EntryOverlayProps) {
  const [visible, setVisible] = useState(active);
  const [topOpacity, setTopOpacity] = useState(0);
  const [bottomOpacity, setBottomOpacity] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }

    // 200ms: first line fades in
    const t1 = setTimeout(() => setTopOpacity(1), 200);
    // 400ms: second line fades in
    const t2 = setTimeout(() => setBottomOpacity(1), 400);
    // 2000ms: both fade out
    const t3 = setTimeout(() => {
      setFadingOut(true);
      setTopOpacity(0);
      setBottomOpacity(0);
    }, 2000);
    // 2800ms: remove from DOM
    const t4 = setTimeout(() => setVisible(false), 2800);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [active]);

  if (!visible) return null;

  const transitionDuration = fadingOut ? "600ms" : "400ms";

  return (
    <div
      style={{
        position: "fixed",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        zIndex: 55,
        pointerEvents: "none",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <p
        style={{
          fontFamily: "var(--font-serif)",
          fontStyle: "italic",
          fontWeight: 400,
          fontSize: isMobile ? "18px" : "24px",
          color: "var(--text-secondary)",
          margin: 0,
          opacity: topOpacity,
          transition: `opacity ${transitionDuration} ease`,
          textAlign: "center",
          padding: "0 24px",
        }}
      >
        2,847 Canadians have shared their renewal experience
      </p>

      <p
        style={{
          fontFamily: "var(--font-sans)",
          fontWeight: 400,
          fontSize: isMobile ? "12px" : "14px",
          color: "var(--text-tertiary)",
          margin: 0,
          marginTop: "8px",
          opacity: bottomOpacity,
          transition: `opacity ${transitionDuration} ease`,
          textAlign: "center",
          padding: "0 24px",
        }}
      >
        Enter your postal code to see your area
      </p>
    </div>
  );
}
