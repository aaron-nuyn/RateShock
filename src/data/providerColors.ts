// Provider brand color palette for "Color by Provider" mode
export const PROVIDER_COLORS: Record<string, string> = {
  "Intact": "#003A70",
  "Aviva": "#FDB813",
  "TD Insurance": "#34A853",
  "Desjardins": "#00874E",
  "The Co-operators": "#0066A1",
  "Wawanesa": "#8B2332",
  "Economical / Definity": "#E36F1E",
  "RSA": "#1D3C6E",
  "Allstate": "#003DA5",
  "CAA": "#ED1C24",
  "CAA Insurance": "#ED1C24",
  "Belairdirect": "#FF6600",
  "ICBC": "#00529B",
  "SGI": "#006341",
  "MPI": "#003B71",
  "Sonnet": "#6B2D8B",
  "Beneva": "#004C97",
  "La Capitale": "#0057A8",
  "Promutuel": "#2E6B3F",
  "SSQ Insurance": "#1C4587",
  "AMA Insurance": "#0065A4",
};

// Fallback for unknown providers
export function getProviderColor(provider: string): string {
  return PROVIDER_COLORS[provider] ?? "#888888";
}
