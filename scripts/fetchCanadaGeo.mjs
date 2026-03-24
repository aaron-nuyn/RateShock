/**
 * Downloads Natural Earth 50m admin-1 provinces GeoJSON,
 * filters to Canada, simplifies, and saves as a compact JSON file.
 *
 * Run: node scripts/fetchCanadaGeo.mjs
 */

import { writeFileSync } from "fs";
import * as topojsonServer from "topojson-server";
import * as topojsonSimplify from "topojson-simplify";
import * as topojsonClient from "topojson-client";

// Natural Earth 50m admin-1 provinces with Great Lakes cut out
const URLS = [
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces_lakes.geojson",
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces.geojson",
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_1_states_provinces_lakes.geojson",
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_1_states_provinces.geojson",
];

async function fetchUrl(url) {
  console.log(`Fetching ${url.split("/").pop()}...`);
  const res = await fetch(url, {
    headers: { "User-Agent": "rateshock-build" },
    signal: AbortSignal.timeout(240_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Province name normalization — map NE names to standard abbreviations
const PROVINCE_ABBRS = {
  "British Columbia": "BC",
  Alberta: "AB",
  Saskatchewan: "SK",
  Manitoba: "MB",
  Ontario: "ON",
  Quebec: "QC",
  "Québec": "QC",
  "New Brunswick": "NB",
  "Nova Scotia": "NS",
  "Prince Edward Island": "PE",
  "Newfoundland and Labrador": "NL",
  Yukon: "YT",
  "Northwest Territories": "NT",
  Nunavut: "NU",
};

const PUBLIC_INSURANCE = new Set(["BC", "SK", "MB"]);

async function main() {
  let geojson = null;

  for (const url of URLS) {
    try {
      geojson = await fetchUrl(url);
      console.log(`Loaded ${geojson.features.length} total features`);
      break;
    } catch (err) {
      console.log(`  Failed: ${err.message}`);
    }
  }

  if (!geojson) {
    console.error("All URLs failed!");
    process.exit(1);
  }

  // Filter to Canada
  const canadaFeatures = geojson.features.filter(
    (f) =>
      f.properties.admin === "Canada" ||
      f.properties.iso_a2 === "CA" ||
      f.properties.adm0_a3 === "CAN"
  );

  console.log(`Found ${canadaFeatures.length} Canadian province features`);

  // Log provinces found
  let totalVertices = 0;
  for (const f of canadaFeatures) {
    const name = f.properties.name;
    const coords =
      f.geometry.type === "MultiPolygon"
        ? f.geometry.coordinates
        : [f.geometry.coordinates];
    let verts = 0;
    for (const poly of coords) {
      for (const ring of poly) verts += ring.length;
    }
    totalVertices += verts;
    console.log(`  ${name}: ${f.geometry.type} (${verts} vertices)`);
  }
  console.log(`Total vertices before simplification: ${totalVertices}`);

  // Create a clean FeatureCollection with only the properties we need
  const cleanFeatures = canadaFeatures.map((f) => {
    const name = f.properties.name;
    const abbr = PROVINCE_ABBRS[name] || f.properties.iso_3166_2?.split("-")[1] || name.substring(0, 2).toUpperCase();

    return {
      type: "Feature",
      properties: {
        name,
        abbr,
        insuranceType: PUBLIC_INSURANCE.has(abbr) ? "public" : "private",
      },
      geometry: f.geometry,
    };
  });

  const cleanGeoJSON = { type: "FeatureCollection", features: cleanFeatures };

  // Convert to TopoJSON → simplify → convert back
  const topology = topojsonServer.topology({ provinces: cleanGeoJSON });

  // Pre-simplify (compute simplification weights)
  const presimplified = topojsonSimplify.presimplify(topology);

  // Simplify — target roughly 8000 vertices total
  // The minWeight threshold controls simplification aggressiveness
  // Lower = more simplified. We'll try a few values.
  const simplified = topojsonSimplify.simplify(presimplified, 0.001);

  // Convert back to GeoJSON
  const finalGeoJSON = topojsonClient.feature(
    simplified,
    simplified.objects.provinces
  );

  // Count final vertices
  let finalVerts = 0;
  for (const f of finalGeoJSON.features) {
    const coords =
      f.geometry.type === "MultiPolygon"
        ? f.geometry.coordinates
        : [f.geometry.coordinates];
    for (const poly of coords) {
      for (const ring of poly) finalVerts += ring.length;
    }
  }
  console.log(`Total vertices after simplification: ${finalVerts}`);

  // If still too many, simplify more aggressively
  if (finalVerts > 15000) {
    console.log("Still too many vertices, simplifying more...");
    const moreSimplified = topojsonSimplify.simplify(presimplified, 0.005);
    const moreGeoJSON = topojsonClient.feature(
      moreSimplified,
      moreSimplified.objects.provinces
    );
    let moreVerts = 0;
    for (const f of moreGeoJSON.features) {
      const coords =
        f.geometry.type === "MultiPolygon"
          ? f.geometry.coordinates
          : [f.geometry.coordinates];
      for (const poly of coords) {
        for (const ring of poly) moreVerts += ring.length;
      }
    }
    console.log(`Vertices after aggressive simplification: ${moreVerts}`);
    writeFileSync(
      "src/data/canadaGeo.json",
      JSON.stringify(moreGeoJSON)
    );
  } else {
    writeFileSync("src/data/canadaGeo.json", JSON.stringify(finalGeoJSON));
  }

  // Also save the topology for potential use
  console.log("Done! Saved to src/data/canadaGeo.json");

  // File size
  const { statSync } = await import("fs");
  const stat = statSync("src/data/canadaGeo.json");
  console.log(`File size: ${(stat.size / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
