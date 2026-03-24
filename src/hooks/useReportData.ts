"use client";

import { useMemo } from "react";
import type { Pin } from "@/data/pins";

// ─── Province metadata ───────────────────────────────────────────────

const PROVINCE_INFO: Record<string, { name: string; isPublic: boolean }> = {
  ON: { name: "Ontario", isPublic: false },
  QC: { name: "Quebec", isPublic: false },
  AB: { name: "Alberta", isPublic: false },
  BC: { name: "British Columbia", isPublic: true },
  MB: { name: "Manitoba", isPublic: true },
  SK: { name: "Saskatchewan", isPublic: true },
  NS: { name: "Nova Scotia", isPublic: false },
  NB: { name: "New Brunswick", isPublic: false },
  PE: { name: "Prince Edward Island", isPublic: false },
  NL: { name: "Newfoundland and Labrador", isPublic: false },
  NT: { name: "Northwest Territories", isPublic: false },
  NU: { name: "Nunavut", isPublic: false },
  YT: { name: "Yukon", isPublic: false },
};

function fsaToProvince(fsa: string): string {
  const map: Record<string, string> = {
    A: "NL", B: "NS", C: "PE", E: "NB",
    G: "QC", H: "QC", J: "QC",
    K: "ON", L: "ON", M: "ON", N: "ON", P: "ON",
    R: "MB", S: "SK", T: "AB", V: "BC",
    X: "NT", Y: "YT",
  };
  return map[fsa[0]] ?? "";
}

// FSA → recognizable area name for provider geographic spread
const FSA_CITY: Record<string, string> = {
  M5V: "GTA", M5H: "GTA", M4W: "GTA", M6G: "GTA", M5A: "GTA",
  M4E: "GTA", M9V: "GTA", L5B: "GTA", L4S: "GTA",
  V5K: "Vancouver", V6B: "Vancouver", V6E: "Vancouver",
  V3R: "Surrey", V7P: "N. Vancouver",
  H2X: "Montreal", H3A: "Montreal", H2Y: "Montreal",
  H3B: "Montreal", H4A: "Montreal",
  T2P: "Calgary", T2N: "Calgary", T2G: "Calgary", T3H: "Calgary",
  T5J: "Edmonton", T5K: "Edmonton", T6G: "Edmonton",
  K1P: "Ottawa", K1N: "Ottawa", K2P: "Ottawa",
  R3C: "Winnipeg", R3B: "Winnipeg", R3T: "Winnipeg",
  B3H: "Halifax", B3K: "Halifax", B3J: "Halifax",
};

function fsaToCity(fsa: string): string {
  return FSA_CITY[fsa] ?? fsa;
}

// ─── Helpers ─────────────────────────────────────────────────────────

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function isCleanRecord(pin: Pin): boolean {
  if (pin.insuranceType === "Auto") {
    return pin.atFaultClaims === 0 && (pin.minorConvictions === undefined || pin.minorConvictions === 0);
  }
  if (pin.insuranceType === "Home") return pin.homeClaims === 0;
  return false;
}

function hasClaimsData(pin: Pin): boolean {
  if (pin.insuranceType === "Auto") return pin.atFaultClaims !== undefined;
  if (pin.insuranceType === "Home") return pin.homeClaims !== undefined;
  return false;
}

// ─── Types ───────────────────────────────────────────────────────────

export interface ProvinceData {
  name: string;
  code: string;
  isPublic: boolean;
  median: number;
  postCount: number;
  shoppingPercent: number;
  topProvider: { name: string; median: number };
  cleanRecordMedian: number | null;
  /** Average lat/lng for "View on map" flyTo */
  centroid: [number, number];
}

export interface ProviderData {
  name: string;
  nationalMedian: number;
  postCount: number;
  worstArea: { name: string; median: number };
  bestArea: { name: string; median: number };
}

export interface ReportData {
  nationalMedian: number;
  totalPosts: number;
  provinces: ProvinceData[];
  providers: ProviderData[];
  cleanRecord: {
    median: number;
    withClaimsMedian: number;
  };
  actions: {
    staying: number;
    considering: number;
    shopping: number;
    switched: number;
  };
  switchOutcome: {
    medianSavings: number | null;
  };
}

// ─── Hook ────────────────────────────────────────────────────────────

export function useReportData(allPins: Pin[]): ReportData {
  return useMemo(() => {
    const totalPosts = allPins.length;
    const nationalMedian = median(allPins.map((p) => p.percentageChange));

    // ── Group pins by province ──
    const byProvince = new Map<string, Pin[]>();
    for (const pin of allPins) {
      const prov = fsaToProvince(pin.postalCode);
      if (!prov) continue;
      const arr = byProvince.get(prov) ?? [];
      arr.push(pin);
      byProvince.set(prov, arr);
    }

    // ── Province data ──
    const provinces: ProvinceData[] = [];
    for (const [code, pins] of byProvince) {
      const info = PROVINCE_INFO[code];
      if (!info) continue;

      const med = median(pins.map((p) => p.percentageChange));

      // Shopping %
      const shoppers = pins.filter(
        (p) => p.action === "Actively shopping" || p.action === "Already switched"
      );
      const shoppingPercent = Math.round((shoppers.length / pins.length) * 100);

      // Top provider
      const provCounts = new Map<string, { count: number; changes: number[] }>();
      for (const p of pins) {
        const existing = provCounts.get(p.provider) ?? { count: 0, changes: [] };
        existing.count++;
        existing.changes.push(p.percentageChange);
        provCounts.set(p.provider, existing);
      }
      let topProvName = "";
      let topProvCount = 0;
      for (const [name, data] of provCounts) {
        if (data.count > topProvCount) { topProvName = name; topProvCount = data.count; }
      }
      const topProvMedian = median(provCounts.get(topProvName)?.changes ?? []);

      // Clean record median
      const cleanPins = pins.filter((p) => hasClaimsData(p) && isCleanRecord(p));
      const cleanRecordMedian = cleanPins.length >= 3
        ? median(cleanPins.map((p) => p.percentageChange))
        : null;

      // Centroid
      const avgLat = pins.reduce((s, p) => s + p.coordinates[0], 0) / pins.length;
      const avgLng = pins.reduce((s, p) => s + p.coordinates[1], 0) / pins.length;

      provinces.push({
        name: info.name,
        code,
        isPublic: info.isPublic,
        median: med,
        postCount: pins.length,
        shoppingPercent,
        topProvider: { name: topProvName, median: topProvMedian },
        cleanRecordMedian,
        centroid: [avgLat, avgLng],
      });
    }

    // Sort by median descending (worst first)
    provinces.sort((a, b) => b.median - a.median);

    // ── Provider data ──
    const byProvider = new Map<string, Pin[]>();
    for (const pin of allPins) {
      const arr = byProvider.get(pin.provider) ?? [];
      arr.push(pin);
      byProvider.set(pin.provider, arr);
    }

    const providers: ProviderData[] = [];
    for (const [name, pins] of byProvider) {
      if (pins.length < 3) continue; // Skip providers with too few posts

      const natMed = median(pins.map((p) => p.percentageChange));

      // Geographic spread: group by city/area
      const byArea = new Map<string, number[]>();
      for (const p of pins) {
        const city = fsaToCity(p.postalCode);
        const arr = byArea.get(city) ?? [];
        arr.push(p.percentageChange);
        byArea.set(city, arr);
      }

      let worstArea = { name: "", median: -Infinity };
      let bestArea = { name: "", median: Infinity };
      for (const [area, changes] of byArea) {
        const areaMed = median(changes);
        if (areaMed > worstArea.median) worstArea = { name: area, median: areaMed };
        if (areaMed < bestArea.median) bestArea = { name: area, median: areaMed };
      }

      // If only one area, use province code as fallback
      if (worstArea.name === bestArea.name) {
        const provCode = fsaToProvince(pins[0].postalCode);
        worstArea = { name: worstArea.name, median: worstArea.median };
        bestArea = { name: provCode, median: bestArea.median };
      }

      providers.push({
        name,
        nationalMedian: natMed,
        postCount: pins.length,
        worstArea: { name: worstArea.name, median: Math.round(worstArea.median) },
        bestArea: { name: bestArea.name, median: Math.round(bestArea.median) },
      });
    }

    // Sort by median descending
    providers.sort((a, b) => b.nationalMedian - a.nationalMedian);

    // ── Clean record vs claims ──
    const withClaims = allPins.filter(hasClaimsData);
    const cleanPins = withClaims.filter(isCleanRecord);
    const claimsPins = withClaims.filter((p) => !isCleanRecord(p));

    const cleanMedian = cleanPins.length > 0
      ? median(cleanPins.map((p) => p.percentageChange))
      : nationalMedian;
    const withClaimsMedian = claimsPins.length > 0
      ? median(claimsPins.map((p) => p.percentageChange))
      : nationalMedian;

    // ── Actions ──
    const staying = allPins.filter((p) => p.action === "Staying").length;
    const considering = allPins.filter((p) => p.action === "Considering switching").length;
    const shopping = allPins.filter((p) => p.action === "Actively shopping").length;
    const switched = allPins.filter((p) => p.action === "Already switched").length;

    const actionTotal = staying + considering + shopping + switched;
    const actions = {
      staying: Math.round((staying / actionTotal) * 100),
      considering: Math.round((considering / actionTotal) * 100),
      shopping: Math.round((shopping / actionTotal) * 100),
      switched: Math.round((switched / actionTotal) * 100),
    };

    // ── Switch outcome (estimated savings) ──
    const switchedPins = allPins.filter((p) => p.action === "Already switched");
    const stayingPins = allPins.filter((p) => p.action === "Staying");
    let medianSavings: number | null = null;
    if (switchedPins.length >= 3 && stayingPins.length >= 3) {
      const stayingMed = median(stayingPins.map((p) => p.percentageChange));
      const switchedMed = median(switchedPins.map((p) => p.percentageChange));
      const avgPremium = 2400; // Reasonable Canadian average
      const savingsPct = stayingMed - switchedMed;
      if (savingsPct > 0) {
        medianSavings = Math.round((savingsPct / 100) * avgPremium / 10) * 10; // Round to nearest $10
      }
    }

    return {
      nationalMedian,
      totalPosts,
      provinces,
      providers,
      cleanRecord: { median: cleanMedian, withClaimsMedian },
      actions,
      switchOutcome: { medianSavings },
    };
  }, [allPins]);
}
