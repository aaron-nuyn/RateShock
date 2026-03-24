"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";

interface ZoomTrackerProps {
  onZoomChange: (pinOpacity: number, dotOpacity: number, zoomDist: number) => void;
}

const ZOOM_FAR = 16;
const ZOOM_NEAR = 6;

// Far-zoom rectangles visible when zoomed out, fade as 3D letters appear
const DOT_FADE_FAR = 14; // rectangles fully visible above this
const DOT_FADE_NEAR = 8; // rectangles fully gone below this

export default function ZoomTracker({ onZoomChange }: ZoomTrackerProps) {
  const { camera } = useThree();
  const lastRounded = useRef(-1);

  useFrame(() => {
    const dist = camera.position.length();
    const t = Math.max(0, Math.min(1, (dist - ZOOM_NEAR) / (ZOOM_FAR - ZOOM_NEAR)));
    const pinOpacity = 1 - t;
    // Dot opacity: visible when far, fades out as you zoom in
    const dotT = Math.max(0, Math.min(1, (dist - DOT_FADE_NEAR) / (DOT_FADE_FAR - DOT_FADE_NEAR)));
    const dotOpacity = dotT * 0.65; // peak at 0.65 opacity

    const rounded = Math.round(pinOpacity * 100) + Math.round(dotOpacity * 100) * 1000;
    if (rounded !== lastRounded.current) {
      lastRounded.current = rounded;
      onZoomChange(pinOpacity, dotOpacity, dist);
    }
  });

  return null;
}
