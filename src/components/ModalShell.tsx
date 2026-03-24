"use client";

import { useEffect, useState, useRef, useCallback } from "react";

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  isMobile?: boolean;
}

export default function ModalShell({ open, onClose, children, isMobile = false }: ModalShellProps) {
  const [visible, setVisible] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);

  // Drag-to-dismiss (mobile)
  const [dragY, setDragY] = useState(0);
  const dragStartY = useRef(0);
  const isDragging = useRef(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      setDragY(0);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
    } else {
      setVisible(false);
      const timer = setTimeout(() => setShouldRender(false), 200);
      return () => clearTimeout(timer);
    }
  }, [open]);

  // Focus trap: keep focus within modal while open
  useEffect(() => {
    if (!open || !shouldRender) return;
    const container = isMobile ? sheetRef.current : modalRef.current;
    if (!container) return;

    // Focus first focusable element
    const focusable = container.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length > 0) focusable[0].focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const focusable = container!.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, shouldRender, onClose, isMobile]);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    const rect = sheetRef.current?.getBoundingClientRect();
    if (!rect) return;
    const touchY = e.touches[0].clientY;
    if (touchY - rect.top < 32) {
      isDragging.current = true;
      dragStartY.current = e.touches[0].clientY;
    }
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging.current) return;
    const dy = e.touches[0].clientY - dragStartY.current;
    if (dy > 0) setDragY(dy);
  }, []);

  const onTouchEnd = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    const sheetHeight = sheetRef.current?.offsetHeight ?? 400;
    if (dragY > sheetHeight * 0.3) {
      onClose();
    }
    setDragY(0);
  }, [dragY, onClose]);

  if (!shouldRender) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: visible ? "auto" : "none",
      }}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "var(--bg-overlay)",
          opacity: visible ? 1 : 0,
          transition: "opacity 200ms ease",
        }}
      />

      {/* Desktop centered modal */}
      {!isMobile && (
        <div
          ref={modalRef}
          style={{
            position: "relative",
            zIndex: 201,
            width: "480px",
            maxWidth: "calc(100vw - 32px)",
            maxHeight: "85vh",
            overflowY: "auto",
            background: "var(--bg-card)",
            borderRadius: "var(--radius-xl)",
            boxShadow: "var(--shadow-xl)",
            padding: "28px 32px 32px",
            transform: visible ? "translateY(0)" : "translateY(12px)",
            opacity: visible ? 1 : 0,
            transition: "transform 250ms ease-out, opacity 200ms ease",
          }}
        >
          {children}
        </div>
      )}

      {/* Mobile bottom sheet */}
      {isMobile && (
        <div
          ref={sheetRef}
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 201,
            maxHeight: "90vh",
            display: "flex",
            flexDirection: "column",
            background: "var(--bg-card)",
            borderRadius: "var(--radius-xl) var(--radius-xl) 0 0",
            boxShadow: "0 -4px 32px rgba(0,0,0,0.1)",
            transform: visible ? `translateY(${dragY}px)` : "translateY(100%)",
            transition: isDragging.current ? "none" : "transform 300ms ease-out",
          }}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          {/* Drag handle — mobile only */}
          <div style={{ display: "flex", justifyContent: "center", padding: "8px 0 4px", flexShrink: 0 }}>
            <div style={{ width: "40px", height: "4px", borderRadius: "2px", background: "rgba(0,0,0,0.1)" }} />
          </div>

          {/* Scrollable content */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "0 20px",
              paddingBottom: "max(24px, env(safe-area-inset-bottom))",
            }}
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
