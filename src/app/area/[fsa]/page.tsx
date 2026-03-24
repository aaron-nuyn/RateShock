"use client";

import { useEffect, useState, useCallback, use } from "react";
import dynamic from "next/dynamic";
import Overlay from "@/components/Overlay";
import DetailPanel from "@/components/DetailPanel";
import PostModal from "@/components/PostModal";
import VerifyModal from "@/components/VerifyModal";
import FilterPanel, { type FilterState } from "@/components/FilterPanel";
import NeighbourhoodDrawer from "@/components/NeighbourhoodDrawer";
import CompareCard from "@/components/CompareCard";
import type { Pin } from "@/data/pins";
import { samplePins } from "@/data/pins";
import { fsaLookup } from "@/data/fsaLookup";
import { latLngToPosition } from "@/utils/geoProjection";

const CanadaMap = dynamic(() => import("@/components/CanadaMap"), { ssr: false });

export default function AreaPage({ params }: { params: Promise<{ fsa: string }> }) {
  const { fsa } = use(params);
  const fsaUpper = fsa.toUpperCase();

  const [flyToTarget, setFlyToTarget] = useState<[number, number, number] | null>(null);
  const [selectedPin, setSelectedPin] = useState<Pin | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [currentPostalCode, setCurrentPostalCode] = useState(fsaUpper);
  const [userPins, setUserPins] = useState<Pin[]>([]);
  const [droppingPin, setDroppingPin] = useState<Pin | null>(null);
  const [filter, setFilter] = useState<FilterState>({ colorMode: "sentiment", selectedProviders: new Set() });
  const [comparePin, setComparePin] = useState<Pin | null>(null);
  const [showCompare, setShowCompare] = useState(false);

  const allPins = [...samplePins, ...userPins];

  // Fly to FSA on mount
  useEffect(() => {
    const entry = fsaLookup[fsaUpper];
    if (entry) {
      const pos = latLngToPosition(entry.lat, entry.lng);
      // Small delay so the canvas has time to mount
      const t = setTimeout(() => setFlyToTarget(pos), 500);
      return () => clearTimeout(t);
    }
  }, [fsaUpper]);

  const handleFlyTo = useCallback((target: [number, number, number]) => {
    setFlyToTarget(target);
  }, []);

  const handleNewPin = useCallback((pin: Pin) => {
    const pos = latLngToPosition(pin.coordinates[0], pin.coordinates[1]);
    setFlyToTarget(pos);
    setDroppingPin(pin);
    setCurrentPostalCode(pin.postalCode);
  }, []);

  const handleDropComplete = useCallback(() => {
    if (droppingPin) {
      setUserPins((prev) => [...prev, droppingPin]);
      setComparePin(droppingPin);
      setShowCompare(true);
      setDroppingPin(null);
    }
  }, [droppingPin]);

  return (
    <main className="relative w-full h-screen paper-noise" style={{ background: "#F7F5F2" }}>
      <CanadaMap
        flyToTarget={flyToTarget}
        onCameraArrived={() => {}}
        onPinClick={setSelectedPin}
        userPins={userPins}
        droppingPin={droppingPin}
        onDropComplete={handleDropComplete}
        filter={filter}
      />
      <Overlay
        onFlyTo={handleFlyTo}
        onPostClick={() => setPostModalOpen(true)}
        onVerifyClick={() => setVerifyModalOpen(true)}
        currentPostalCode={currentPostalCode}
        onPostalCodeChange={setCurrentPostalCode}
      />
      <FilterPanel allPins={allPins} filter={filter} onChange={setFilter} />
      <NeighbourhoodDrawer
        fsa={currentPostalCode || fsaUpper}
        allPins={allPins}
        visible={true}
        onPinClick={setSelectedPin}
      />
      <DetailPanel pin={selectedPin} onClose={() => setSelectedPin(null)} />
      <PostModal
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        initialPostalCode={currentPostalCode}
        onSubmit={handleNewPin}
      />
      <VerifyModal
        open={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        initialPostalCode={currentPostalCode}
        onSubmit={handleNewPin}
      />
      <CompareCard
        pin={comparePin}
        allPins={allPins}
        visible={showCompare}
        onDismiss={() => setShowCompare(false)}
      />
    </main>
  );
}
