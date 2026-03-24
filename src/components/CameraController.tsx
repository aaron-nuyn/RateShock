"use client";

import { useRef, useEffect, useCallback } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import { MapControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

interface CameraControllerProps {
  target: [number, number, number] | null;
  onArrived?: () => void;
  isMobile?: boolean;
  storyActive?: boolean;
  storyCameraPosition?: [number, number, number] | null;
  onCtrlScrollHint?: () => void;
}

// Default camera positions — looking down at Canada from ~45° angle
const DEFAULT_POSITION = new THREE.Vector3(0, 12, -10);
const DEFAULT_TARGET = new THREE.Vector3(-1, 0, 0);

// Mobile: ~30% further back so the map fits the narrower viewport
const MOBILE_DEFAULT_POSITION = new THREE.Vector3(0, 15.6, -13);

// Pan bounds — soft rubber-band
const MAX_PAN = 6;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

// ─── Reusable temp vectors ───
const _spherical = new THREE.Spherical();
const _panDelta = new THREE.Vector3();

export default function CameraController({
  target,
  onArrived,
  isMobile = false,
  storyActive = false,
  storyCameraPosition,
  onCtrlScrollHint,
}: CameraControllerProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, gl } = useThree();

  // ─── Fly-to animation state ───
  const animating = useRef(false);
  const animStart = useRef(0);
  const animDuration = 1.2;
  const startPos = useRef(new THREE.Vector3());
  const endPos = useRef(new THREE.Vector3());
  const startTarget = useRef(new THREE.Vector3());
  const endTarget = useRef(new THREE.Vector3());

  // ─── Ctrl+scroll tilt state ───
  const targetPolarAngle = useRef<number | null>(null);

  // ─── Double-click zoom state ───
  const dblClickZoom = useRef<{
    active: boolean;
    startTime: number;
    startDist: number;
    endDist: number;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
  } | null>(null);

  // ─── Keyboard pan/zoom state ───
  const keyPanTarget = useRef(new THREE.Vector3());
  const keyPanActive = useRef(false);
  const keyZoomTarget = useRef<number | null>(null);

  // ─── Cursor style state ───
  const isDragging = useRef(false);

  const defaultPos = isMobile ? MOBILE_DEFAULT_POSITION : DEFAULT_POSITION;

  // Sync controls target on mount
  useEffect(() => {
    camera.up.set(0, 1, 0);
    if (controlsRef.current) {
      controlsRef.current.target.copy(DEFAULT_TARGET);
      controlsRef.current.update();
    }
  }, [camera]);

  // Trigger fly-to when target changes
  useEffect(() => {
    if (!target || !controlsRef.current) return;

    const [x, y, z] = target;
    animating.current = true;
    animStart.current = 0;

    startPos.current.copy(camera.position);
    startTarget.current.copy(controlsRef.current.target);

    endPos.current.set(x, 3, z - 2);
    endTarget.current.set(x, y, z);
  }, [target, camera]);

  // ─── Ctrl+scroll for tilt ───
  // Track physical Ctrl/Meta key state so we can distinguish real Ctrl+scroll
  // from trackpad pinch (which browsers report as ctrlKey + wheel).
  const physicalCtrl = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") physicalCtrl.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") physicalCtrl.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = gl.domElement;

    const handleWheel = (e: WheelEvent) => {
      if (storyActive) return;

      // Only treat as tilt if the physical Ctrl/Meta key is held.
      // Trackpad pinch sets e.ctrlKey but the physical key isn't down —
      // let those through as normal zoom for MapControls.
      if ((e.ctrlKey || e.metaKey) && physicalCtrl.current) {
        e.preventDefault();
        e.stopPropagation();

        const controls = controlsRef.current;
        if (!controls) return;

        const currentPolar = controls.getPolarAngle();
        const delta = e.deltaY * 0.001;
        const newPolar = THREE.MathUtils.clamp(
          currentPolar + delta,
          Math.PI * 0.1,
          Math.PI * 0.45
        );
        targetPolarAngle.current = newPolar;
      }
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [gl, storyActive]);

  // ─── Double-click zoom ───
  useEffect(() => {
    const canvas = gl.domElement;
    let lastClickTime = 0;
    let lastButton = -1;

    const handlePointerDown = (e: PointerEvent) => {
      if (storyActive) return;
      const now = Date.now();
      if (now - lastClickTime < 300 && e.button === lastButton) {
        // Double-click detected
        const controls = controlsRef.current;
        if (!controls) return;

        // Raycast to Y=0 plane to find map point under cursor
        const rect = canvas.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const hit = new THREE.Vector3();
        if (!raycaster.ray.intersectPlane(plane, hit)) return;

        const currentDist = camera.position.distanceTo(controls.target);

        if (e.button === 0) {
          // Left double-click: zoom in toward point
          const targetDist = Math.max(currentDist * 0.6, isMobile ? 4 : 2);
          // Pan target slightly toward click point
          const newTarget = controls.target.clone().lerp(hit, 0.3);
          dblClickZoom.current = {
            active: true,
            startTime: performance.now() / 1000,
            startDist: currentDist,
            endDist: targetDist,
            startTarget: controls.target.clone(),
            endTarget: newTarget,
          };
        } else if (e.button === 2) {
          // Right double-click: zoom out
          const targetDist = Math.min(currentDist * 1.5, isMobile ? 22 : 25);
          dblClickZoom.current = {
            active: true,
            startTime: performance.now() / 1000,
            startDist: currentDist,
            endDist: targetDist,
            startTarget: controls.target.clone(),
            endTarget: controls.target.clone(),
          };
        }

        lastClickTime = 0; // reset to prevent triple-click
      } else {
        lastClickTime = now;
        lastButton = e.button;
      }
    };

    // Prevent context menu on right-click for double-right-click zoom
    const handleContextMenu = (e: Event) => {
      e.preventDefault();
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("contextmenu", handleContextMenu);
    return () => {
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [gl, camera, storyActive, isMobile]);

  // ─── Keyboard pan/zoom ───
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (storyActive) return;
      // Don't capture when typing in inputs
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const controls = controlsRef.current;
      if (!controls) return;

      const panSpeed = e.shiftKey ? 1.5 : 0.5;

      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault();
          keyPanTarget.current.copy(controls.target);
          keyPanTarget.current.x -= panSpeed;
          keyPanActive.current = true;
          break;
        case "ArrowRight":
          e.preventDefault();
          keyPanTarget.current.copy(controls.target);
          keyPanTarget.current.x += panSpeed;
          keyPanActive.current = true;
          break;
        case "ArrowUp":
          e.preventDefault();
          keyPanTarget.current.copy(controls.target);
          keyPanTarget.current.z -= panSpeed;
          keyPanActive.current = true;
          break;
        case "ArrowDown":
          e.preventDefault();
          keyPanTarget.current.copy(controls.target);
          keyPanTarget.current.z += panSpeed;
          keyPanActive.current = true;
          break;
        case "+":
        case "=":
          e.preventDefault();
          keyZoomTarget.current = Math.max(
            camera.position.distanceTo(controls.target) * 0.8,
            isMobile ? 4 : 2
          );
          break;
        case "-":
          e.preventDefault();
          keyZoomTarget.current = Math.min(
            camera.position.distanceTo(controls.target) * 1.25,
            isMobile ? 22 : 25
          );
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [storyActive, camera, isMobile]);

  // ─── Cursor style: grab/grabbing ───
  useEffect(() => {
    const canvas = gl.domElement;
    if (storyActive) {
      canvas.style.cursor = "default";
      return;
    }
    canvas.style.cursor = "grab";

    const onDown = () => {
      isDragging.current = true;
      canvas.style.cursor = "grabbing";
    };
    const onUp = () => {
      isDragging.current = false;
      canvas.style.cursor = "grab";
    };

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [gl, storyActive]);

  // Story camera target position
  const storyCamTarget = useRef(new THREE.Vector3());

  useFrame(() => {
    if (!controlsRef.current) return;

    // ─── Story mode: smoothly lerp camera toward target position ───
    if (storyActive && storyCameraPosition) {
      const [sx, sy, sz] = storyCameraPosition;
      storyCamTarget.current.set(sx, sy, sz);
      camera.position.lerp(storyCamTarget.current, isMobile ? 0.06 : 0.04);
      controlsRef.current.target.lerp(DEFAULT_TARGET, 0.04);
      controlsRef.current.update();
      return;
    }

    // ─── Fly-to animation ───
    if (animating.current) {
      if (animStart.current === 0) {
        animStart.current = performance.now() / 1000;
      }

      const elapsed = performance.now() / 1000 - animStart.current;
      const t = Math.min(elapsed / animDuration, 1);
      const eased = easeOutCubic(t);

      camera.position.lerpVectors(startPos.current, endPos.current, eased);
      controlsRef.current.target.lerpVectors(
        startTarget.current,
        endTarget.current,
        eased
      );
      controlsRef.current.update();

      if (t >= 1) {
        animating.current = false;
        onArrived?.();
      }
      return;
    }

    // ─── Ctrl+scroll tilt (smooth lerp toward target polar angle) ───
    if (targetPolarAngle.current !== null) {
      const controls = controlsRef.current;
      const current = controls.getPolarAngle();
      const tgt = targetPolarAngle.current;

      if (Math.abs(current - tgt) > 0.001) {
        const distance = camera.position.distanceTo(controls.target);
        const azimuthal = controls.getAzimuthalAngle();
        const newPolar = THREE.MathUtils.lerp(current, tgt, 0.08);

        _spherical.set(distance, newPolar, azimuthal);
        camera.position.setFromSpherical(_spherical).add(controls.target);
        controls.update();
      } else {
        targetPolarAngle.current = null;
      }
    }

    // ─── Double-click zoom animation (400ms ease-out) ───
    if (dblClickZoom.current?.active) {
      const z = dblClickZoom.current;
      const elapsed = performance.now() / 1000 - z.startTime;
      const t = Math.min(elapsed / 0.4, 1);
      const eased = easeOutCubic(t);

      const controls = controlsRef.current;
      const currentDist = THREE.MathUtils.lerp(z.startDist, z.endDist, eased);
      const polar = controls.getPolarAngle();
      const azimuthal = controls.getAzimuthalAngle();

      // Lerp the target toward the click point
      controls.target.lerpVectors(z.startTarget, z.endTarget, eased);

      _spherical.set(currentDist, polar, azimuthal);
      camera.position.setFromSpherical(_spherical).add(controls.target);
      controls.update();

      if (t >= 1) {
        dblClickZoom.current = null;
      }
    }

    // ─── Keyboard pan (smooth lerp) ───
    if (keyPanActive.current) {
      const controls = controlsRef.current;
      const offset = camera.position.clone().sub(controls.target);

      controls.target.lerp(keyPanTarget.current, 0.12);
      camera.position.copy(controls.target).add(offset);
      controls.update();

      if (controls.target.distanceTo(keyPanTarget.current) < 0.01) {
        keyPanActive.current = false;
      }
    }

    // ─── Keyboard zoom (smooth lerp) ───
    if (keyZoomTarget.current !== null) {
      const controls = controlsRef.current;
      const currentDist = camera.position.distanceTo(controls.target);
      const newDist = THREE.MathUtils.lerp(currentDist, keyZoomTarget.current, 0.08);
      const polar = controls.getPolarAngle();
      const azimuthal = controls.getAzimuthalAngle();

      _spherical.set(newDist, polar, azimuthal);
      camera.position.setFromSpherical(_spherical).add(controls.target);
      controls.update();

      if (Math.abs(newDist - keyZoomTarget.current) < 0.05) {
        keyZoomTarget.current = null;
      }
    }

    // ─── Pan bounds (soft rubber-band) ───
    {
      const t = controlsRef.current.target;
      if (Math.abs(t.x) > MAX_PAN || Math.abs(t.z) > MAX_PAN) {
        const offset = camera.position.clone().sub(t);
        t.x = THREE.MathUtils.lerp(
          t.x,
          THREE.MathUtils.clamp(t.x, -MAX_PAN, MAX_PAN),
          0.15
        );
        t.z = THREE.MathUtils.lerp(
          t.z,
          THREE.MathUtils.clamp(t.z, -MAX_PAN, MAX_PAN),
          0.15
        );
        camera.position.copy(t).add(offset);
        controlsRef.current.update();
      }
    }
  });

  return (
    <MapControls
      ref={controlsRef}
      makeDefault
      target={DEFAULT_TARGET}
      enabled={!storyActive}
      enableDamping
      dampingFactor={isMobile ? 0.1 : 0.08}
      screenSpacePanning={false}
      minPolarAngle={Math.PI * 0.1}
      maxPolarAngle={Math.PI * 0.45}
      minDistance={isMobile ? 4 : 2}
      maxDistance={isMobile ? 22 : 25}
      zoomToCursor
      touches={{
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      }}
    />
  );
}
