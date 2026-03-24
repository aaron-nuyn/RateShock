"use client";

import { useState, useCallback, useRef } from "react";
import ModalShell from "./ModalShell";
import PostFormFields, { type PostFormData } from "./PostFormFields";
import { lookupFSA } from "@/data/fsaLookup";
import type { Pin } from "@/data/pins";

interface PostModalProps {
  open: boolean;
  onClose: () => void;
  initialPostalCode?: string;
  onSubmit: (pin: Pin) => void;
  isMobile?: boolean;
}

function validateFSA(code: string): string | undefined {
  if (!code) return "Required";
  const c = code.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]\d[A-Z]$/.test(c) && !/^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/.test(c)) {
    return "Enter a valid Canadian postal code (e.g. M5V)";
  }
  return undefined;
}

const defaultData: PostFormData = {
  postalCode: "",
  insuranceType: "Auto",
  provider: "",
  percentageChange: 15,
  sentiment: 3,
  action: "Considering switching",
  comment: "",
};

export default function PostModal({ open, onClose, initialPostalCode, onSubmit, isMobile = false }: PostModalProps) {
  const [data, setData] = useState<PostFormData>({
    ...defaultData,
    postalCode: initialPostalCode ?? "",
  });
  const [postalCodeError, setPostalCodeError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [buttonShake, setButtonShake] = useState(false);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  // Re-init when open changes
  if (open && data.postalCode === "" && initialPostalCode) {
    setData((d) => ({ ...d, postalCode: initialPostalCode }));
  }

  const isValid = data.postalCode.length >= 3 && data.provider && data.provider !== "Other";

  const handleSubmit = useCallback(() => {
    const fsa = data.postalCode.replace(/\s/g, "").toUpperCase().substring(0, 3);
    const fsaError = validateFSA(fsa);
    if (fsaError) {
      setPostalCodeError(fsaError);
      setButtonShake(true);
      setTimeout(() => setButtonShake(false), 400);
      return;
    }
    if (!data.provider || data.provider === "Other") {
      setSubmitError("Please select a provider");
      setButtonShake(true);
      setTimeout(() => setButtonShake(false), 400);
      return;
    }

    const entry = lookupFSA(fsa + "000");
    const directEntry = lookupFSA(fsa + "1A1");
    const coords = directEntry ?? entry;
    const lat = coords?.lat ?? 50.0;
    const lng = coords?.lng ?? -90.0;

    const newPin: Pin = {
      id: `pin-user-${Date.now()}`,
      postalCode: fsa,
      coordinates: [lat, lng],
      insuranceType: data.insuranceType,
      provider: data.provider,
      percentageChange: data.percentageChange,
      sentiment: data.sentiment,
      action: data.action,
      comment: data.comment || "No comment",
      verified: false,
      timestamp: new Date(),
      displayName: `Driver in ${fsa}`,
      // Claims data (optional — only included if user provided them)
      ...(data.insuranceType === "Auto" && data.atFaultClaims !== undefined && { atFaultClaims: data.atFaultClaims }),
      ...(data.insuranceType === "Auto" && data.minorConvictions !== undefined && { minorConvictions: data.minorConvictions }),
      ...(data.insuranceType === "Home" && data.homeClaims !== undefined && { homeClaims: data.homeClaims }),
    };

    onSubmit(newPin);
    onClose();
  }, [data, onClose, onSubmit]);

  return (
    <ModalShell open={open} onClose={onClose} isMobile={isMobile}>
      {/* ─── Header ─── */}
      <div
        style={{
          position: "relative",
          paddingBottom: "16px",
          borderBottom: "1px solid var(--border-default)",
          marginBottom: "20px",
        }}
      >
        <h2
          style={{
            fontFamily: "var(--font-serif)",
            fontStyle: "italic",
            fontWeight: 400,
            fontSize: "18px",
            color: "var(--text-primary)",
            margin: 0,
            textAlign: "center",
            paddingRight: "32px",
            paddingLeft: "32px",
          }}
        >
          Share your renewal experience
        </h2>
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: "-4px",
            right: "-4px",
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            background: "transparent",
            border: "none",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "14px",
            color: "var(--text-tertiary)",
            transition: "background var(--transition-fast)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.04)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          aria-label="Close"
        >
          ✕
        </button>
      </div>

      {/* ─── Form fields ─── */}
      <PostFormFields
        data={data}
        onChange={setData}
        postalCodeError={postalCodeError}
        onPostalCodeBlur={() => {
          const err = validateFSA(data.postalCode);
          setPostalCodeError(err);
        }}
        isMobile={isMobile}
      />

      {/* Submit error */}
      {submitError && (
        <div style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--sentiment-5-text)", marginTop: "12px", textAlign: "center" }}>
          {submitError}
        </div>
      )}

      {/* ─── Submit button — Heritage Blue primary CTA ─── */}
      <button
        ref={submitBtnRef}
        type="button"
        onClick={handleSubmit}
        disabled={!isValid}
        style={{
          width: "100%",
          height: "48px",
          background: isValid ? "var(--accent-primary)" : "rgba(0,0,0,0.08)",
          color: isValid ? "var(--text-on-accent)" : "var(--text-tertiary)",
          border: "none",
          borderRadius: "var(--radius-pill)",
          fontFamily: "var(--font-sans)",
          fontWeight: 500,
          fontSize: "15px",
          cursor: isValid ? "pointer" : "not-allowed",
          marginTop: "20px",
          transition: "background var(--transition-fast), transform 80ms ease",
          transform: buttonShake ? "translateX(4px)" : "translateX(0)",
          ...(isMobile
            ? {
                position: "sticky",
                bottom: 0,
                paddingBottom: "env(safe-area-inset-bottom)",
              }
            : {}),
        }}
        onMouseEnter={(e) => {
          if (isValid) e.currentTarget.style.background = "var(--accent-primary-hover)";
        }}
        onMouseLeave={(e) => {
          if (isValid) e.currentTarget.style.background = "var(--accent-primary)";
        }}
      >
        Share your letter
      </button>
    </ModalShell>
  );
}
