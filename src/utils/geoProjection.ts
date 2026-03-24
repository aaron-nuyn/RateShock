// Lambert Conformal Conic projection configured for Canada
// Single source of truth for all coordinate placement on the map.
//
// Standard parallels: 49°N and 77°N
// Central meridian: -91.87°
// Reference latitude: 63.39°

import { geoConicConformal, type GeoProjection } from "d3-geo";

// ─── Projection setup ───

const projection: GeoProjection = geoConicConformal()
  .parallels([49, 77])
  .rotate([91.87, 0])
  .center([0, 63.39])
  .scale(1);

// ─── Normalization constants ───
const SCENE_WIDTH = 14;
const SCENE_HEIGHT = 10;
const MAP_SURFACE_Y = 0.04; // top of the extruded province mesh

let offsetX = 0;
let offsetZ = 0;
let scale = 1;
let normalized = false;

/**
 * Call once after loading GeoJSON to compute the normalization transform.
 * Pass all [lng, lat] coordinates from the Canada GeoJSON.
 */
export function computeNormalization(allCoords: [number, number][]) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;

  for (const [lng, lat] of allCoords) {
    const p = projection([lng, lat]);
    if (!p) continue;
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }

  scale = Math.min(SCENE_WIDTH / (maxX - minX), SCENE_HEIGHT / (maxY - minY));
  offsetX = (minX + maxX) / 2;
  offsetZ = (minY + maxY) / 2;
  normalized = true;
}

/**
 * Project geographic coordinates to 2D scene coordinates [x, z].
 * X = east-west, Z = north-south (north is -Z).
 *
 * This is the ONE function that converts lng/lat → scene XZ.
 * All placement (map mesh, pins, labels) must go through this.
 */
export function projectToScene(lng: number, lat: number): [number, number] {
  const p = projection([lng, lat]);
  if (!p) return [0, 0];

  if (!normalized) {
    return [-p[0] * 0.01, -p[1] * 0.01];
  }

  const x = -((p[0] - offsetX) * scale);
  const z = -(p[1] - offsetZ) * scale;

  return [x, z];
}

/**
 * The single source of truth for placing any object on the map surface.
 * Returns [x, y, z] in Three.js world space, with Y at the map surface.
 *
 * Parameter order: (lat, lng) — matches the Pin data format.
 */
export function latLngToPosition(lat: number, lng: number): [number, number, number] {
  const [x, z] = projectToScene(lng, lat);
  return [x, MAP_SURFACE_Y + 0.02, z];
}

/**
 * Compute the visual centroid of a province's projected geometry.
 * Uses bounding box center of all projected vertices — gives better
 * label placement than geographic centroid for oddly-shaped provinces.
 *
 * Returns [x, y, z] with Y above the map surface for label float height.
 */
export function getProvinceCentroid(polygons: [number, number][][][]): [number, number, number] {
  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (const [lng, lat] of ring) {
        const [x, z] = projectToScene(lng, lat);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
    }
  }

  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;

  return [cx, MAP_SURFACE_Y + 0.04, cz];
}
