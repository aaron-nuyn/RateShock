"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import ModalShell from "./ModalShell";
import PostFormFields, { type PostFormData } from "./PostFormFields";
import { lookupFSA } from "@/data/fsaLookup";
import type { Pin } from "@/data/pins";

interface VerifyModalProps {
  open: boolean;
  onClose: () => void;
  initialPostalCode?: string;
  onSubmit: (pin: Pin) => void;
  isMobile?: boolean;
}

// ─── Mock extracted data (simulates OCR) ───
interface ExtractedData {
  provider: string;
  previousPremium: number;
  currentPremium: number;
  policyPeriod: string;
  percentageChange: number;
}

function generateMockExtraction(): ExtractedData {
  const providers = ["Intact", "Aviva", "TD Insurance", "Desjardins", "Belairdirect", "Wawanesa"];
  const provider = providers[Math.floor(Math.random() * providers.length)];
  const previousPremium = 1200 + Math.floor(Math.random() * 3000);
  const pctChange = 8 + Math.floor(Math.random() * 32);
  const currentPremium = Math.round(previousPremium * (1 + pctChange / 100));
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Math.floor(Math.random() * 12)];
  return {
    provider,
    previousPremium,
    currentPremium,
    policyPeriod: `${month} 2025 – ${month} 2026`,
    percentageChange: pctChange,
  };
}

// ─── Processing stages ───
const STAGES = [
  { label: "Scanning...", duration: 600 },
  { label: "Extracting fields...", duration: 600 },
  { label: "Done", duration: 300 },
];

function validateFSA(code: string): string | undefined {
  if (!code) return "Required";
  const c = code.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]\d[A-Z]$/.test(c) && !/^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/.test(c)) {
    return "Enter a valid Canadian postal code (e.g. M5V)";
  }
  return undefined;
}

// ─── Color interpolation for percentage (text-safe) ───
function pctColor(pct: number): string {
  const stops = [
    { pct: 0, r: 39, g: 122, b: 111 },
    { pct: 12, r: 90, g: 138, b: 60 },
    { pct: 25, r: 158, g: 123, b: 31 },
    { pct: 37, r: 180, g: 90, b: 30 },
    { pct: 50, r: 192, g: 48, b: 48 },
  ];
  const c = Math.min(50, Math.max(0, pct));
  let i = 0;
  for (; i < stops.length - 1; i++) if (c <= stops[i + 1].pct) break;
  const a = stops[i], b = stops[Math.min(i + 1, stops.length - 1)];
  const t = a.pct === b.pct ? 0 : (c - a.pct) / (b.pct - a.pct);
  return `rgb(${Math.round(a.r + (b.r - a.r) * t)},${Math.round(a.g + (b.g - a.g) * t)},${Math.round(a.b + (b.b - a.b) * t)})`;
}

export default function VerifyModal({ open, onClose, initialPostalCode, onSubmit, isMobile = false }: VerifyModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState(0);
  const [extracted, setExtracted] = useState<ExtractedData | null>(null);

  const [editProvider, setEditProvider] = useState("");
  const [editPrevPremium, setEditPrevPremium] = useState("");
  const [editCurrPremium, setEditCurrPremium] = useState("");
  const [editPeriod, setEditPeriod] = useState("");
  const [computedPct, setComputedPct] = useState(0);

  const [formData, setFormData] = useState<PostFormData>({
    postalCode: initialPostalCode ?? "",
    insuranceType: "Auto",
    provider: "",
    percentageChange: 0,
    sentiment: 3,
    action: "Considering switching",
    comment: "",
  });
  const [postalCodeError, setPostalCodeError] = useState<string | undefined>();

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setStep(1);
      setImagePreview(null);
      setProcessing(false);
      setProcessingStage(0);
      setExtracted(null);
      setFormData((d) => ({ ...d, postalCode: initialPostalCode ?? "" }));
    }
  }, [open, initialPostalCode]);

  useEffect(() => {
    const prev = parseFloat(editPrevPremium.replace(/[^0-9.]/g, ""));
    const curr = parseFloat(editCurrPremium.replace(/[^0-9.]/g, ""));
    if (prev > 0 && curr > 0) {
      setComputedPct(Math.round(((curr - prev) / prev) * 100));
    }
  }, [editPrevPremium, editCurrPremium]);

  const handleFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setImagePreview(e.target?.result as string);
    };
    reader.readAsDataURL(file);

    setProcessing(true);
    setProcessingStage(0);

    let stageIdx = 0;

    const advanceStage = () => {
      stageIdx++;
      setProcessingStage(stageIdx);
      if (stageIdx < STAGES.length) {
        setTimeout(advanceStage, STAGES[stageIdx].duration);
      } else {
        const mock = generateMockExtraction();
        setExtracted(mock);
        setEditProvider(mock.provider);
        setEditPrevPremium(String(mock.previousPremium));
        setEditCurrPremium(String(mock.currentPremium));
        setEditPeriod(mock.policyPeriod);
        setComputedPct(mock.percentageChange);
        setProcessing(false);
        setStep(2);
      }
    };

    setTimeout(advanceStage, STAGES[0].duration);
  }, []);

  const handleConfirm = useCallback(() => {
    setFormData((d) => ({
      ...d,
      provider: editProvider,
      percentageChange: computedPct,
    }));
    setStep(3);
  }, [editProvider, computedPct]);

  const handleSubmit = useCallback(() => {
    const fsa = formData.postalCode.replace(/\s/g, "").toUpperCase().substring(0, 3);
    const fsaError = validateFSA(fsa);
    if (fsaError) {
      setPostalCodeError(fsaError);
      return;
    }

    const entry = lookupFSA(fsa + "1A1");
    const lat = entry?.lat ?? 50.0;
    const lng = entry?.lng ?? -90.0;

    const prevPremium = parseFloat(editPrevPremium.replace(/[^0-9.]/g, "")) || 0;
    const currPremium = parseFloat(editCurrPremium.replace(/[^0-9.]/g, "")) || 0;

    const newPin: Pin = {
      id: `pin-verified-${Date.now()}`,
      postalCode: fsa,
      coordinates: [lat, lng],
      insuranceType: formData.insuranceType,
      provider: editProvider,
      percentageChange: computedPct,
      sentiment: formData.sentiment,
      action: formData.action,
      comment: formData.comment || "No comment",
      verified: true,
      verifiedData: {
        previousPremium: prevPremium,
        currentPremium: currPremium,
        policyPeriod: editPeriod,
      },
      timestamp: new Date(),
      displayName: `Driver in ${fsa}`,
      ...(formData.insuranceType === "Auto" && formData.atFaultClaims !== undefined && { atFaultClaims: formData.atFaultClaims }),
      ...(formData.insuranceType === "Auto" && formData.minorConvictions !== undefined && { minorConvictions: formData.minorConvictions }),
      ...(formData.insuranceType === "Home" && formData.homeClaims !== undefined && { homeClaims: formData.homeClaims }),
    };

    onSubmit(newPin);
    onClose();
  }, [formData, editProvider, editPrevPremium, editCurrPremium, editPeriod, computedPct, onClose, onSubmit]);

  const inputStyle: React.CSSProperties = {
    fontFamily: "var(--font-sans)",
    fontSize: "14px",
    color: "var(--text-primary)",
    background: "var(--bg-input)",
    border: "1px solid var(--border-input)",
    borderRadius: "var(--radius-md)",
    padding: "10px 14px",
    outline: "none",
    width: "100%",
    boxSizing: "border-box",
  };

  const smallLabelStyle: React.CSSProperties = {
    fontFamily: "var(--font-sans)",
    fontWeight: 500,
    fontSize: "12px",
    color: "var(--text-secondary)",
    marginBottom: "4px",
    display: "block",
  };

  return (
    <ModalShell open={open} onClose={onClose} isMobile={isMobile}>
      {/* Close button (all steps) */}
      <button
        onClick={onClose}
        style={{
          position: "absolute",
          top: "20px",
          right: "20px",
          background: "none",
          border: "none",
          cursor: "pointer",
          fontSize: "18px",
          color: "var(--text-tertiary)",
          padding: "4px",
          lineHeight: 1,
          zIndex: 2,
        }}
        aria-label="Close"
      >
        ✕
      </button>

      {/* STEP 1: Upload */}
      {step === 1 && (
        <div>
          <h2
            style={{
              fontFamily: "var(--font-serif)",
              fontStyle: "italic",
              fontSize: "20px",
              color: "var(--text-primary)",
              margin: "0 0 24px 0",
              textAlign: "center",
            }}
          >
            Verify a renewal letter
          </h2>

          {/* Drop zone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            style={{
              width: "100%",
              height: "280px",
              border: "2px dashed var(--border-input)",
              borderRadius: "var(--radius-lg)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              background: processing ? "rgba(0,0,0,0.02)" : "transparent",
              transition: "background var(--transition-normal)",
            }}
          >
            {processing ? (
              <div style={{ textAlign: "center" }}>
                <div style={{ width: "200px", height: "3px", background: "var(--border-default)", borderRadius: "2px", overflow: "hidden", marginBottom: "16px" }}>
                  <div
                    style={{
                      height: "100%",
                      background: "var(--accent-verified-fill)",
                      borderRadius: "2px",
                      width: `${((processingStage + 1) / STAGES.length) * 100}%`,
                      transition: "width 400ms ease",
                    }}
                  />
                </div>
                <div style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--text-primary)" }}>
                  {STAGES[Math.min(processingStage, STAGES.length - 1)].label}
                </div>
              </div>
            ) : (
              <>
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" style={{ marginBottom: "16px", opacity: 0.25 }}>
                  <path d="M12 16V4M12 4L8 8M12 4L16 8" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 14V18C4 19.1 4.9 20 6 20H18C19.1 20 20 19.1 20 18V14" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontStyle: "italic",
                    fontSize: "16px",
                    color: "var(--text-primary)",
                    marginBottom: "8px",
                  }}
                >
                  Take a photo or upload your renewal letter
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "16px" }}>
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <rect x="5" y="1" width="6" height="10" rx="2" stroke="var(--text-tertiary)" strokeWidth="1.2" />
                    <rect x="6" y="7" width="4" height="5" fill="var(--text-tertiary)" rx="1" />
                    <rect x="4" y="10" width="8" height="5" rx="2" stroke="var(--text-tertiary)" strokeWidth="1.2" />
                  </svg>
                  <span style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--text-tertiary)" }}>
                    Your image is processed on-device and never stored
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                  style={{
                    fontFamily: "var(--font-sans)",
                    fontWeight: 500,
                    fontSize: "13px",
                    color: "var(--text-primary)",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-input)",
                    borderRadius: "var(--radius-pill)",
                    padding: "8px 20px",
                    cursor: "pointer",
                  }}
                >
                  Choose file
                </button>
              </>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf"
            capture="environment"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
          />
        </div>
      )}

      {/* STEP 2: Extraction & Confirmation */}
      {step === 2 && extracted && (
        <div>
          <h2
            style={{
              fontFamily: "var(--font-serif)",
              fontStyle: "italic",
              fontSize: "20px",
              color: "var(--text-primary)",
              margin: "0 0 20px 0",
              textAlign: "center",
            }}
          >
            Confirm extracted details
          </h2>

          <div style={{ display: "flex", gap: "20px" }}>
            {/* Left: blurred image preview */}
            <div
              style={{
                flex: "0 0 55%",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
                position: "relative",
                minHeight: "280px",
                background: "var(--bg-muted)",
              }}
            >
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Uploaded letter"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    filter: "blur(12px)",
                  }}
                />
              )}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(255,255,255,0.4)",
                  backdropFilter: "blur(4px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--text-tertiary)", textAlign: "center" }}>
                  <svg width="24" height="24" viewBox="0 0 16 16" fill="none" style={{ display: "block", margin: "0 auto 8px" }}>
                    <rect x="5" y="1" width="6" height="10" rx="2" stroke="var(--text-tertiary)" strokeWidth="1.2" />
                    <rect x="4" y="10" width="8" height="5" rx="2" stroke="var(--text-tertiary)" strokeWidth="1.2" />
                  </svg>
                  Image blurred for privacy
                </div>
              </div>
            </div>

            {/* Right: editable extracted fields */}
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={smallLabelStyle}>Provider</label>
                <input
                  style={inputStyle}
                  value={editProvider}
                  onChange={(e) => setEditProvider(e.target.value)}
                />
              </div>
              <div>
                <label style={smallLabelStyle}>Previous premium</label>
                <input
                  style={inputStyle}
                  value={editPrevPremium}
                  onChange={(e) => setEditPrevPremium(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder="$0"
                />
              </div>
              <div>
                <label style={smallLabelStyle}>Current premium</label>
                <input
                  style={inputStyle}
                  value={editCurrPremium}
                  onChange={(e) => setEditCurrPremium(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder="$0"
                />
              </div>
              <div>
                <label style={smallLabelStyle}>Calculated increase</label>
                <div
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontStyle: "italic",
                    fontSize: "24px",
                    color: pctColor(computedPct),
                    lineHeight: 1.2,
                  }}
                >
                  +{computedPct}%
                </div>
              </div>
              <div>
                <label style={smallLabelStyle}>Policy period</label>
                <input
                  style={inputStyle}
                  value={editPeriod}
                  onChange={(e) => setEditPeriod(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div style={{ marginTop: "16px", fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>
            Confirm these details are correct
          </div>

          <div style={{ display: "flex", gap: "16px", marginTop: "8px", fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--text-secondary)" }}>
            <span style={{ color: "var(--accent-verified)" }}>✓ Image processed locally</span>
            <span style={{ color: "var(--accent-verified)" }}>✓ Original will be discarded</span>
          </div>

          <div style={{ display: "flex", gap: "12px", marginTop: "20px", alignItems: "center" }}>
            <button
              type="button"
              onClick={handleConfirm}
              style={{
                flex: 1,
                height: "44px",
                background: "var(--accent-primary)",
                color: "var(--text-on-accent)",
                border: "none",
                borderRadius: "var(--radius-pill)",
                fontFamily: "var(--font-sans)",
                fontWeight: 500,
                fontSize: "14px",
                cursor: "pointer",
                transition: "background var(--transition-fast)",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--accent-primary-hover)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "var(--accent-primary)")}
            >
              Looks right
            </button>
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setImagePreview(null);
                setExtracted(null);
              }}
              style={{
                background: "none",
                border: "none",
                fontFamily: "var(--font-sans)",
                fontSize: "13px",
                color: "var(--text-secondary)",
                cursor: "pointer",
                textDecoration: "underline",
                textUnderlineOffset: "2px",
              }}
            >
              Re-upload
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Post form (pre-filled + locked) */}
      {step === 3 && (
        <div>
          <h2
            style={{
              fontFamily: "var(--font-serif)",
              fontStyle: "italic",
              fontSize: "20px",
              color: "var(--text-primary)",
              margin: "0 0 24px 0",
              textAlign: "center",
            }}
          >
            Add your post
          </h2>

          <PostFormFields
            data={formData}
            onChange={setFormData}
            postalCodeError={postalCodeError}
            onPostalCodeBlur={() => {
              const err = validateFSA(formData.postalCode);
              setPostalCodeError(err);
            }}
            isMobile={isMobile}
            lockedPercentage={computedPct}
            lockedProvider={editProvider}
          />

          <button
            type="button"
            onClick={handleSubmit}
            style={{
              width: "100%",
              height: "48px",
              background: "var(--accent-primary)",
              color: "var(--text-on-accent)",
              border: "none",
              borderRadius: "var(--radius-pill)",
              fontFamily: "var(--font-sans)",
              fontWeight: 500,
              fontSize: "15px",
              cursor: "pointer",
              marginTop: "24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              transition: "background var(--transition-fast)",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "var(--accent-primary-hover)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "var(--accent-primary)")}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <path d="M8 1L3 3.5V7.5C3 10.85 5.1 13.93 8 15C10.9 13.93 13 10.85 13 7.5V3.5L8 1Z" fill="var(--accent-verified-fill)" />
              <path d="M6.5 8.5L7.5 9.5L9.5 6.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Drop your verified pin
          </button>
        </div>
      )}
    </ModalShell>
  );
}
