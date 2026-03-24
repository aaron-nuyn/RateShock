// Province data loaded from Natural Earth 50m admin-1 provinces (with lakes)
// GeoJSON is pre-processed and stored in canadaGeo.json
// Coordinates are [lng, lat] pairs in WGS84

import canadaGeoJSON from "./canadaGeo.json";

export interface ProvinceData {
  id: string;
  name: string;
  abbr: string;
  insuranceType: "public" | "private";
  // Array of polygons; each polygon is an array of rings (outer + holes);
  // each ring is an array of [lng, lat] coordinate pairs
  polygons: [number, number][][][];
}

/**
 * Returns all [lng, lat] coordinates from all provinces.
 * Used to compute projection normalization bounds.
 */
export function getAllCoordinates(): [number, number][] {
  const coords: [number, number][] = [];
  for (const feature of canadaGeoJSON.features) {
    const g = feature.geometry;
    if (g.type === "MultiPolygon") {
      for (const poly of g.coordinates) {
        for (const ring of poly) {
          for (const pt of ring) {
            coords.push(pt as [number, number]);
          }
        }
      }
    } else if (g.type === "Polygon") {
      for (const ring of g.coordinates) {
        for (const pt of ring) {
          coords.push(pt as [number, number]);
        }
      }
    }
  }
  return coords;
}

export const provinces: ProvinceData[] = canadaGeoJSON.features.map(
  (feature) => {
    const props = feature.properties;
    const g = feature.geometry;

    // Normalize geometry to consistent MultiPolygon-like array
    const polygons: [number, number][][][] =
      g.type === "MultiPolygon"
        ? (g.coordinates as [number, number][][][])
        : [g.coordinates as [number, number][][]];

    return {
      id: props.abbr.toLowerCase(),
      name: props.name,
      abbr: props.abbr,
      insuranceType: props.insuranceType as "public" | "private",
      polygons,
    };
  }
);
