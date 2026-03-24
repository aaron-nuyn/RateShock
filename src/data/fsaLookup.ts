// Forward Sortation Area (FSA) centroids — first 3 characters of Canadian postal codes
// Maps FSA → { lat, lng, name }
// This is a representative subset covering major areas across all provinces

export interface FSAEntry {
  lat: number;
  lng: number;
  name: string;
}

export const fsaLookup: Record<string, FSAEntry> = {
  // British Columbia
  "V5K": { lat: 49.2827, lng: -123.0207, name: "Vancouver, East" },
  "V6B": { lat: 49.2820, lng: -123.1171, name: "Vancouver, Downtown" },
  "V6E": { lat: 49.2860, lng: -123.1340, name: "Vancouver, West End" },
  "V6Z": { lat: 49.2780, lng: -123.1230, name: "Vancouver, Central" },
  "V7P": { lat: 49.3200, lng: -123.1000, name: "North Vancouver" },
  "V8W": { lat: 48.4284, lng: -123.3656, name: "Victoria, Downtown" },
  "V8V": { lat: 48.4150, lng: -123.3700, name: "Victoria, James Bay" },
  "V1Y": { lat: 49.8880, lng: -119.4960, name: "Kelowna" },
  "V2A": { lat: 49.5000, lng: -119.5900, name: "Penticton" },
  "V3R": { lat: 49.1900, lng: -122.8000, name: "Surrey" },

  // Alberta
  "T2P": { lat: 51.0486, lng: -114.0708, name: "Calgary, Downtown" },
  "T2N": { lat: 51.0640, lng: -114.0900, name: "Calgary, Northwest" },
  "T2G": { lat: 51.0380, lng: -114.0570, name: "Calgary, Southeast" },
  "T3H": { lat: 51.0500, lng: -114.1800, name: "Calgary, West" },
  "T5J": { lat: 53.5461, lng: -113.4938, name: "Edmonton, Downtown" },
  "T5K": { lat: 53.5560, lng: -113.5100, name: "Edmonton, Central" },
  "T6G": { lat: 53.5230, lng: -113.5270, name: "Edmonton, University" },
  "T4N": { lat: 52.2681, lng: -113.8112, name: "Red Deer" },
  "T1J": { lat: 49.6935, lng: -112.8418, name: "Lethbridge" },

  // Saskatchewan
  "S7K": { lat: 52.1332, lng: -106.6700, name: "Saskatoon, Central" },
  "S7N": { lat: 52.1400, lng: -106.6400, name: "Saskatoon, North" },
  "S4P": { lat: 50.4452, lng: -104.6189, name: "Regina, Downtown" },
  "S4S": { lat: 50.4300, lng: -104.5900, name: "Regina, South" },

  // Manitoba
  "R3C": { lat: 49.8951, lng: -97.1384, name: "Winnipeg, Downtown" },
  "R3B": { lat: 49.9000, lng: -97.1500, name: "Winnipeg, Exchange District" },
  "R3T": { lat: 49.8100, lng: -97.1500, name: "Winnipeg, Fort Garry" },
  "R3L": { lat: 49.8700, lng: -97.1300, name: "Winnipeg, River Heights" },
  "R7A": { lat: 49.8400, lng: -99.9500, name: "Brandon" },

  // Ontario
  "M5V": { lat: 43.6426, lng: -79.3871, name: "Toronto, Downtown" },
  "M5H": { lat: 43.6510, lng: -79.3830, name: "Toronto, Financial District" },
  "M4W": { lat: 43.6770, lng: -79.3800, name: "Toronto, Rosedale" },
  "M6G": { lat: 43.6670, lng: -79.4230, name: "Toronto, Little Italy" },
  "M5A": { lat: 43.6540, lng: -79.3630, name: "Toronto, St. Lawrence" },
  "M4E": { lat: 43.6760, lng: -79.2970, name: "Toronto, The Beaches" },
  "M9V": { lat: 43.7440, lng: -79.5880, name: "Toronto, Rexdale" },
  "K1P": { lat: 45.4215, lng: -75.6972, name: "Ottawa, Downtown" },
  "K1N": { lat: 45.4300, lng: -75.6800, name: "Ottawa, Sandy Hill" },
  "K2P": { lat: 45.4150, lng: -75.6950, name: "Ottawa, Centretown" },
  "N2L": { lat: 43.4723, lng: -80.5449, name: "Waterloo" },
  "N6A": { lat: 42.9849, lng: -81.2453, name: "London, Downtown" },
  "L8P": { lat: 43.2557, lng: -79.8711, name: "Hamilton, Downtown" },
  "L5B": { lat: 43.5890, lng: -79.6441, name: "Mississauga, City Centre" },
  "L4S": { lat: 43.8700, lng: -79.4300, name: "Richmond Hill" },
  "P3E": { lat: 46.4917, lng: -80.9930, name: "Sudbury" },
  "P7B": { lat: 48.3809, lng: -89.2477, name: "Thunder Bay" },
  "K7L": { lat: 44.2312, lng: -76.4860, name: "Kingston" },

  // Quebec
  "H2X": { lat: 45.5152, lng: -73.5651, name: "Montréal, Plateau" },
  "H3A": { lat: 45.5048, lng: -73.5772, name: "Montréal, Downtown" },
  "H2Y": { lat: 45.5080, lng: -73.5560, name: "Montréal, Old Port" },
  "H3B": { lat: 45.5020, lng: -73.5700, name: "Montréal, Centre-Ville" },
  "H4A": { lat: 45.4700, lng: -73.6100, name: "Montréal, NDG" },
  "G1R": { lat: 46.8139, lng: -71.2080, name: "Québec City, Old Town" },
  "G1K": { lat: 46.8120, lng: -71.2200, name: "Québec City, Saint-Roch" },
  "J1H": { lat: 45.4042, lng: -71.8929, name: "Sherbrooke" },
  "G5R": { lat: 48.4306, lng: -68.5240, name: "Rimouski" },

  // New Brunswick
  "E1C": { lat: 46.0878, lng: -64.7782, name: "Moncton, Downtown" },
  "E2L": { lat: 45.2733, lng: -66.0633, name: "Saint John, Uptown" },
  "E3B": { lat: 45.9636, lng: -66.6431, name: "Fredericton" },

  // Nova Scotia
  "B3H": { lat: 44.6488, lng: -63.5752, name: "Halifax, South End" },
  "B3K": { lat: 44.6550, lng: -63.5870, name: "Halifax, North End" },
  "B3J": { lat: 44.6476, lng: -63.5728, name: "Halifax, Downtown" },
  "B1P": { lat: 46.1368, lng: -60.1942, name: "Sydney" },

  // Prince Edward Island
  "C1A": { lat: 46.2382, lng: -63.1311, name: "Charlottetown" },
  "C1E": { lat: 46.2400, lng: -63.1500, name: "Charlottetown, East" },

  // Newfoundland and Labrador
  "A1B": { lat: 47.5615, lng: -52.7126, name: "St. John's" },
  "A1C": { lat: 47.5700, lng: -52.7100, name: "St. John's, Downtown" },
  "A2H": { lat: 48.9500, lng: -55.5700, name: "Gander" },

  // Northwest Territories
  "X1A": { lat: 62.4540, lng: -114.3718, name: "Yellowknife" },

  // Yukon
  "Y1A": { lat: 60.7212, lng: -135.0568, name: "Whitehorse" },

  // Nunavut
  "X0A": { lat: 63.7467, lng: -68.5170, name: "Iqaluit" },
};

// Validate Canadian postal code format: A1A 1A1 or A1A1A1
export function isValidPostalCode(code: string): boolean {
  const cleaned = code.replace(/\s/g, '').toUpperCase();
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(cleaned);
}

// Extract FSA (first 3 chars) and look up
export function lookupFSA(postalCode: string): FSAEntry | null {
  const cleaned = postalCode.replace(/\s/g, '').toUpperCase();
  const fsa = cleaned.substring(0, 3);
  return fsaLookup[fsa] || null;
}
