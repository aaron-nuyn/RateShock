"use client";

import { useState, useEffect } from "react";

export interface ViewportInfo {
  width: number;
  height: number;
  isMobile: boolean;   // < 768
  isTablet: boolean;   // 768–1024
  isDesktop: boolean;  // > 1024
  isTouchDevice: boolean;
}

function getViewport(): ViewportInfo {
  if (typeof window === "undefined") {
    return { width: 1024, height: 768, isMobile: false, isTablet: false, isDesktop: true, isTouchDevice: false };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  return {
    width: w,
    height: h,
    isMobile: w < 768,
    isTablet: w >= 768 && w <= 1024,
    isDesktop: w > 1024,
    isTouchDevice: "ontouchstart" in window || navigator.maxTouchPoints > 0,
  };
}

export function useViewport(): ViewportInfo {
  const [vp, setVp] = useState(getViewport);

  useEffect(() => {
    function onResize() {
      setVp(getViewport());
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return vp;
}
