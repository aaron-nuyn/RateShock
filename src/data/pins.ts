export interface VerifiedData {
  previousPremium: number;
  currentPremium: number;
  policyPeriod: string;
}

export interface Pin {
  id: string;
  postalCode: string;
  coordinates: [number, number]; // [lat, lng]
  insuranceType: "Auto" | "Home";
  provider: string;
  percentageChange: number;
  sentiment: 1 | 2 | 3 | 4 | 5;
  action: "Staying" | "Considering switching" | "Actively shopping" | "Already switched";
  comment: string;
  verified: boolean;
  verifiedData?: VerifiedData;
  timestamp: Date;
  displayName: string;

  // Auto-specific (only present when insuranceType === "Auto")
  atFaultClaims?: 0 | 1 | 2 | 3;      // "3" means "3+"
  minorConvictions?: 0 | 1 | 2 | 3;    // "3" means "3+"

  // Home-specific (only present when insuranceType === "Home")
  homeClaims?: 0 | 1 | 2 | 3;          // "3" means "3+"
}

// Sentiment → color mapping
export const SENTIMENT_COLORS: Record<number, string> = {
  1: "#4AADA1", // content — muted teal
  2: "#8BBF6A", // sage
  3: "#D4A843", // warm amber
  4: "#D97A3E", // burnt orange
  5: "#E05252", // furious — hot coral
};

// ─── FSA geocoding table ─────────────────────────────────────────────
const FSA_COORDINATES: Record<string, [number, number]> = {
  // Brampton
  "L6P": [43.7315, -79.7624], "L6R": [43.7156, -79.7280], "L6S": [43.7050, -79.7105],
  "L6T": [43.6920, -79.7230], "L6V": [43.6850, -79.7560], "L6W": [43.7080, -79.7680],
  "L6X": [43.7260, -79.7450], "L6Y": [43.7180, -79.7820], "L6Z": [43.7400, -79.7350],
  "L7A": [43.7500, -79.7750],
  // Scarborough
  "M1B": [43.8060, -79.1940], "M1C": [43.7840, -79.1620], "M1E": [43.7630, -79.1870],
  "M1G": [43.7710, -79.2160], "M1H": [43.7670, -79.2390], "M1J": [43.7440, -79.2350],
  "M1K": [43.7270, -79.2560], "M1L": [43.7110, -79.2810], "M1M": [43.7160, -79.2310],
  "M1P": [43.7570, -79.2730], "M1R": [43.7500, -79.2950], "M1S": [43.7850, -79.2620],
  "M1T": [43.7830, -79.3000], "M1V": [43.8150, -79.2810], "M1W": [43.7990, -79.3180],
  "M1X": [43.8360, -79.2140],
  // Mississauga
  "L4T": [43.6840, -79.6230], "L4V": [43.6710, -79.6350], "L4W": [43.6380, -79.6130],
  "L4X": [43.6260, -79.6280], "L4Y": [43.5940, -79.6130], "L4Z": [43.6070, -79.6460],
  "L5A": [43.5810, -79.6280], "L5B": [43.5900, -79.6050], "L5C": [43.5650, -79.6210],
  "L5E": [43.5740, -79.5850], "L5G": [43.5570, -79.5970], "L5H": [43.5310, -79.5870],
  "L5J": [43.5120, -79.6170], "L5K": [43.5230, -79.5680], "L5L": [43.5450, -79.5640],
  "L5M": [43.5690, -79.5480], "L5N": [43.5920, -79.5620], "L5R": [43.5820, -79.5290],
  "L5V": [43.5630, -79.5120], "L5W": [43.5480, -79.5270],
  // Toronto core
  "M4W": [43.6790, -79.3860], "M5V": [43.6390, -79.3950], "M5A": [43.6540, -79.3600],
  "M6G": [43.6690, -79.4220], "M6H": [43.6590, -79.4400], "M5T": [43.6530, -79.3980],
  "M4X": [43.6680, -79.3660], "M4Y": [43.6650, -79.3830],
  // Rest of GTA
  "L3R": [43.8420, -79.3730], "L3S": [43.8690, -79.3200], "L4H": [43.8370, -79.5080],
  "L6A": [43.8560, -79.4620], "L1S": [43.8350, -79.0870], "L1T": [43.8510, -79.0600],
  "L6H": [43.4530, -79.6870], "L6J": [43.4450, -79.6650], "L6K": [43.4370, -79.6450],
  // Ottawa
  "K1A": [45.4215, -75.6972], "K1N": [45.4340, -75.6830], "K1P": [45.4230, -75.6930],
  "K2P": [45.4130, -75.6990], "K1S": [45.4060, -75.6870],
  // Montreal
  "H2X": [45.5170, -73.5690], "H3A": [45.5040, -73.5750], "H2Y": [45.5080, -73.5580],
  "H3G": [45.4970, -73.5810], "H4A": [45.4740, -73.5940],
  // Vancouver
  "V5K": [49.2810, -123.0440], "V6B": [49.2780, -123.1140], "V6E": [49.2830, -123.1270],
  "V5Z": [49.2640, -123.1090], "V6A": [49.2790, -123.0970],
  // Calgary
  "T2P": [51.0480, -114.0710], "T2G": [51.0360, -114.0530], "T3A": [51.0750, -114.1580],
  "T2N": [51.0630, -114.0880],
  // Edmonton
  "T5J": [53.5410, -113.4890], "T6G": [53.5230, -113.5280], "T5K": [53.5530, -113.5080],
  // Winnipeg
  "R3C": [49.8880, -97.1470], "R3B": [49.8980, -97.1380], "R2L": [49.9130, -97.0950],
  // Halifax
  "B3H": [44.6370, -63.5930], "B3K": [44.6520, -63.5830], "B3L": [44.6450, -63.5970],
  // Rest of Canada scatter
  "S4P": [50.4452, -104.6189], "E1C": [46.0878, -64.7782], "A1B": [47.5615, -52.7126],
  "C1A": [46.2382, -63.1311], "X0E": [62.4540, -114.3718], "Y1A": [60.7212, -135.0568],
};

// ─── Area definitions ────────────────────────────────────────────────
interface AreaDef {
  name: string;
  fsas: string[];
  count: number;
  pctRange: [number, number];
  pctMedian: number;
  sentimentWeights: [number, number, number, number, number]; // [s1, s2, s3, s4, s5] cumulative
  actionWeights: [number, number, number, number]; // [staying, considering, shopping, switched] cumulative
  providers: string[];
  verifiedRate: number;
  cleanRecordRate: number;
  insuranceAutoRate: number;
  prevPremiumRange: [number, number];
  comments: string[];
  displayPrefix: string;
}

const AREAS: AreaDef[] = [
  {
    name: "Brampton",
    fsas: ["L6P", "L6R", "L6S", "L6T", "L6V", "L6W", "L6X", "L6Y", "L6Z", "L7A"],
    count: 28,
    pctRange: [18, 45], pctMedian: 32,
    sentimentWeights: [0, 0, 0.07, 0.35, 1.0],
    actionWeights: [0.15, 0.40, 0.80, 1.0],
    providers: ["Intact", "Aviva", "Aviva", "Intact", "TD Insurance", "Desjardins", "Economical"],
    verifiedRate: 0.45,
    cleanRecordRate: 0.60,
    insuranceAutoRate: 0.90,
    prevPremiumRange: [2400, 5200],
    displayPrefix: "Driver in",
    comments: [
      "Clean record 12 years. No claims. Intact wants $4,200 now. Was $3,100 last year.",
      "My neighbour with the same car and same record pays $800 less with a different provider.",
      "I've called 6 brokers this week. Best quote is still $3,400.",
      "This is a Brampton tax. Nothing else to call it.",
      "NOT ONE CLAIM IN 15 YEARS. +38%. Explain that to me.",
      "Two cars, both clean. $7,800 combined. This is insane.",
      "My daughter got quoted $5,800 for a used Civic. She's 21 with zero tickets.",
      "Same postal code, same car, same driver. +$1,100 from last year.",
      "I literally cannot afford to drive to work anymore.",
      "Aviva dropped me. DROPPED ME. Clean record. They said my area is too high risk.",
      "Moved here from Mississauga. Exact same everything. $900 more per year.",
      "Called my broker crying. She said she hears it every day now.",
      "We're subsidizing fraud we have nothing to do with.",
      "Went to 4 brokers. They all just shrugged.",
      "15 years with Intact. Loyalty discount? $40. Premium increase? $680.",
      "My parents are considering moving out of Brampton just for the insurance.",
      "Just paid it. What else can you do.",
      "Coworker in Hamilton pays half what I pay. Same age, same car, same record.",
      "$4,800 for a 2020 RAV4. Clean record. I park in a garage.",
      "Three families on my street are shopping right now. Nobody's finding deals.",
      "I've given up trying to understand it. They'll charge whatever they want.",
      "Switched from Intact to Economical. Saved $200. Still up $500 from last year.",
      "My son got his licence. Adding him costs more than my entire premium used to be.",
      "This isn't insurance. This is a lottery and we always lose.",
      "Every year I say this is the year I leave Brampton. Every year I stay and pay.",
      "Filed a complaint with FSRA. Got a form letter back.",
      "Broker said Brampton is the most expensive city in Canada to insure a car. Believe it.",
      "Zero claims zero tickets and I'm paying like I total a car every year.",
    ],
  },
  {
    name: "Scarborough",
    fsas: ["M1B", "M1C", "M1E", "M1G", "M1H", "M1J", "M1K", "M1L", "M1M", "M1P", "M1R", "M1S", "M1T", "M1V", "M1W", "M1X"],
    count: 22,
    pctRange: [15, 42], pctMedian: 29,
    sentimentWeights: [0, 0, 0.10, 0.50, 1.0],
    actionWeights: [0.20, 0.50, 0.85, 1.0],
    providers: ["Intact", "Aviva", "TD Insurance", "Desjardins", "Economical", "Belair Direct"],
    verifiedRate: 0.40,
    cleanRecordRate: 0.60,
    insuranceAutoRate: 0.85,
    prevPremiumRange: [2200, 4800],
    displayPrefix: "Driver in",
    comments: [
      "How is Scarborough rated the same as downtown for risk? I park in a garage.",
      "Went from $2,800 to $3,600 with zero claims.",
      "My daughter got quoted $6,200 for a 2019 Civic. She's 22 with a clean record.",
      "Clean record since 2009. TD just hit me with +32%. No explanation.",
      "Neighbours comparing notes. Nobody under $3,000 anymore.",
      "I don't even drive during rush hour. Still paying like I commute to Mars.",
      "Switched from TD to Aviva. Net savings: $150. Still up $400 overall.",
      "They told me my postal code is a 'high frequency area.' It's a residential street.",
      "Insurance is now my second-largest monthly expense after rent.",
      "Got rear-ended in a parking lot. Not my fault. Rate went up anyway.",
      "Two accidents in my area this year. Neither was me. I'm still paying for them.",
      "My friend in Etobicoke pays $1,200 less. Same insurer. Same coverage. Same car.",
      "Seriously considering just taking the TTC full time.",
      "The renewal letter arrives and my stomach drops every single time.",
      "Added winter tires. Added a dashcam. Took a driving course. Premium went up.",
      "Every quote starts with 'Well, for your area...' and I know it's going to hurt.",
      "Been with the same company 8 years. They treat me like a new driver.",
      "My brother moved to Ottawa. His insurance dropped by $1,800. Same car.",
      "$3,900 for a 2018 Corolla. I'm 40 with a clean record. HOW.",
      "Just resigned myself to it. Scarborough is Scarborough.",
      "I actually laughed when I saw the renewal. Then I stopped laughing.",
      "Shopping around is exhausting when every quote is terrible.",
    ],
  },
  {
    name: "Mississauga",
    fsas: ["L4T", "L4V", "L4W", "L4X", "L4Y", "L4Z", "L5A", "L5B", "L5C", "L5E", "L5G", "L5H", "L5J", "L5K", "L5L", "L5M", "L5N", "L5R", "L5V", "L5W"],
    count: 18,
    pctRange: [14, 38], pctMedian: 25,
    sentimentWeights: [0, 0, 0.20, 0.60, 1.0],
    actionWeights: [0.25, 0.55, 0.85, 1.0],
    providers: ["Intact", "Aviva", "TD Insurance", "Desjardins", "Economical", "Sonnet"],
    verifiedRate: 0.35,
    cleanRecordRate: 0.65,
    insuranceAutoRate: 0.85,
    prevPremiumRange: [2000, 4400],
    displayPrefix: "Driver in",
    comments: [
      "Every year it goes up, every year they say 'market conditions.' What conditions?",
      "Switched from TD to Sonnet. Saved $380 but lost my broker.",
      "Two drivers, zero claims, $5,400 combined. This city is getting unaffordable.",
      "Mississauga used to be cheaper than Toronto. Not anymore.",
      "My agent said I should be happy it's only +21%. He was serious.",
      "Bundled home and auto. Net discount: $120. Net increase: $560.",
      "Friends in the same building getting wildly different quotes. Makes no sense.",
      "I'm 55 with 30 years clean driving. Treated like a 19-year-old.",
      "Moved from downtown TO to Mississauga for space. Insurance ate the savings.",
      "Sonnet quoted me $400 less than my current. Still more than last year.",
      "The variance in this city is wild. My neighbour pays $1,000 less.",
      "Considering dropping comprehensive. Can't justify the cost anymore.",
      "Third straight year of 15%+ increases. When does it stop?",
      "Home insurance up 22%. Building had one claim last year — not mine.",
      "My broker sends me a gift card every renewal. Feels like hush money.",
      "I don't understand how they can raise rates when I haven't changed anything.",
      "Shopped around. Best I found was still $200 more than last year's rate.",
      "Paying $3,200 for a car I use three days a week.",
    ],
  },
  {
    name: "Toronto downtown",
    fsas: ["M4W", "M5V", "M5A", "M6G", "M6H", "M5T", "M4X", "M4Y"],
    count: 12,
    pctRange: [10, 28], pctMedian: 19,
    sentimentWeights: [0, 0.10, 0.40, 0.80, 1.0],
    actionWeights: [0.40, 0.70, 0.90, 1.0],
    providers: ["TD Insurance", "Sonnet", "Belair Direct", "Intact", "Aviva"],
    verifiedRate: 0.30,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.65,
    prevPremiumRange: [1600, 3600],
    displayPrefix: "Driver in",
    comments: [
      "Up 18% but honestly expected worse based on what I'm hearing from friends in Brampton.",
      "Condo insurance up 22%. Building had one claim last year — not mine.",
      "Downtown isn't cheap but at least it's not Brampton pricing.",
      "Sold my car. Bike + TTC + occasional Uber is cheaper than insuring it.",
      "Rosedale address and still getting hit with +24%. Nowhere is safe.",
      "Home insurance up 15%. No claims. No changes. Just vibes.",
      "Switched from Intact to Sonnet online. Took 10 minutes. Saved $340.",
      "My building's insurance went up so my condo fees went up. Double hit.",
      "Student in M5T. Quoted $4,800. I don't even own a car — this is for a rental.",
      "The 'discount' they gave me was a joke — net +16%.",
      "Bundled with my partner's policy. Only way to keep it under $2,500.",
      "Every year I think about leaving Ontario. Every year.",
    ],
  },
  {
    name: "Rest of GTA",
    fsas: ["L3R", "L3S", "L4H", "L6A", "L1S", "L1T", "L6H", "L6J", "L6K"],
    count: 10,
    pctRange: [12, 30], pctMedian: 21,
    sentimentWeights: [0, 0.05, 0.30, 0.75, 1.0],
    actionWeights: [0.30, 0.60, 0.85, 1.0],
    providers: ["Intact", "TD Insurance", "Aviva", "Co-operators", "Desjardins"],
    verifiedRate: 0.30,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.80,
    prevPremiumRange: [1800, 3800],
    displayPrefix: "Driver in",
    comments: [
      "Markham is creeping up to Scarborough pricing. Not good.",
      "Vaughan used to be reasonable. Not anymore.",
      "Moved to Ajax thinking it'd be cheaper. It was. For one year.",
      "Oakville rates aren't bad compared to Brampton but still +19%.",
      "My Markham quote was $600 more than a friend in Waterloo. Same car, same age.",
      "Pickering is getting lumped in with Scarborough now. Unfair.",
      "Clean record in L3R. $3,100 for a Mazda3. This is York Region, not downtown.",
      "Vaughan broker said everyone's going up 15-20% minimum this cycle.",
      "Called Co-operators. Saved $280 by switching from TD. Still up overall.",
      "The whole GTA is a mess. Doesn't matter where exactly you are.",
    ],
  },
  {
    name: "Ottawa",
    fsas: ["K1A", "K1N", "K1P", "K2P", "K1S"],
    count: 8,
    pctRange: [8, 22], pctMedian: 15,
    sentimentWeights: [0, 0.20, 0.65, 0.90, 1.0],
    actionWeights: [0.35, 0.65, 0.85, 1.0],
    providers: ["Desjardins", "Intact", "TD Insurance", "Co-operators", "Belair Direct"],
    verifiedRate: 0.25,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.75,
    prevPremiumRange: [1400, 2800],
    displayPrefix: "Driver in",
    comments: [
      "Ottawa's not terrible but +15% on a clean record still stings.",
      "Called my broker. She said everyone's up this year. Found me a $200 discount by bundling home.",
      "Government town, government pace. Insurance still goes up though.",
      "Moved from the GTA. Insurance dropped 30% immediately. Same car, same record.",
      "K1N is pretty reasonable but I'm hearing horror stories from coworkers who commute from Gatineau.",
      "Desjardins bumped me 12%. Switched to Belair. Net savings: $180.",
      "Compared to what I'm hearing from Toronto, I should be grateful. Still annoying.",
      "Our increases are modest by Ontario standards. Still wish they'd explain why.",
    ],
  },
  {
    name: "Montreal",
    fsas: ["H2X", "H3A", "H2Y", "H3G", "H4A"],
    count: 8,
    pctRange: [10, 25], pctMedian: 17,
    sentimentWeights: [0, 0.10, 0.50, 0.85, 1.0],
    actionWeights: [0.30, 0.60, 0.85, 1.0],
    providers: ["Desjardins", "Desjardins", "Intact", "SSQ Insurance", "Beneva"],
    verifiedRate: 0.25,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.80,
    prevPremiumRange: [1200, 2600],
    displayPrefix: "Driver in",
    comments: [
      "Quebec has no-fault but rates still climb. +19% this year with Desjardins.",
      "Switched from Desjardins to SSQ. Saved about $250.",
      "Montreal isn't as bad as Toronto but don't tell me 17% is normal.",
      "Student in H2X. Quoted $2,400. I bike everywhere but need the car for weekends.",
      "My condo insurance doubled in 3 years. Building is 1985, no claims.",
      "Beneva offered me a loyalty discount. Still net +14%.",
      "The Quebec system is supposed to protect us. Doesn't feel like it lately.",
      "Intact was cheapest. Switched from Desjardins after 6 years. Felt weird.",
    ],
  },
  {
    name: "Vancouver",
    fsas: ["V5K", "V6B", "V6E", "V5Z", "V6A"],
    count: 8,
    pctRange: [5, 18], pctMedian: 12,
    sentimentWeights: [0.10, 0.45, 0.80, 0.95, 1.0],
    actionWeights: [0.60, 0.85, 0.95, 1.0],
    providers: ["ICBC", "ICBC", "ICBC", "ICBC", "ICBC"],
    verifiedRate: 0.25,
    cleanRecordRate: 0.80,
    insuranceAutoRate: 0.90,
    prevPremiumRange: [1400, 2800],
    displayPrefix: "Driver in",
    comments: [
      "ICBC up 11%. At least it's predictable I guess.",
      "Can't switch. ICBC is ICBC. Just have to eat it.",
      "Everyone complains about ICBC but have you seen Ontario rates? We're fine.",
      "Public insurance means I can't shop around. Mixed blessing.",
      "+14% with no claims. ICBC says costs are up across the board.",
      "My optional coverage went up more than basic. BCAA couldn't beat it.",
      "Moved from Ontario. Even with ICBC increases, I'm saving $1,500 a year.",
      "Van isn't cheap for anything. Insurance is just part of the cost of living here.",
    ],
  },
  {
    name: "Calgary",
    fsas: ["T2P", "T2G", "T3A", "T2N"],
    count: 6,
    pctRange: [12, 30], pctMedian: 22,
    sentimentWeights: [0, 0.05, 0.35, 0.80, 1.0],
    actionWeights: [0.30, 0.60, 0.85, 1.0],
    providers: ["Intact", "TD Insurance", "AMA Insurance", "Co-operators", "Aviva"],
    verifiedRate: 0.30,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.85,
    prevPremiumRange: [1600, 3200],
    displayPrefix: "Driver in",
    comments: [
      "Alberta deregulated and it hasn't helped. +26% this year.",
      "AMA was cheapest but still $400 more than last year.",
      "Hailstorm two years ago. Didn't file a claim. Rate still went up for 'area risk.'",
      "Calgary to Edmonton, same insurer. Edmonton was $300 cheaper. Why?",
      "Oil patch guys driving trucks pay insane rates. Drags everyone up.",
      "Switched from TD to Co-operators. Saved $350 but the app is terrible.",
    ],
  },
  {
    name: "Edmonton",
    fsas: ["T5J", "T6G", "T5K"],
    count: 5,
    pctRange: [10, 26], pctMedian: 18,
    sentimentWeights: [0, 0.10, 0.45, 0.85, 1.0],
    actionWeights: [0.30, 0.60, 0.85, 1.0],
    providers: ["Intact", "TD Insurance", "AMA Insurance", "Wawanesa"],
    verifiedRate: 0.20,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.80,
    prevPremiumRange: [1400, 2800],
    displayPrefix: "Driver in",
    comments: [
      "Edmonton isn't the worst in Alberta but +18% on a clean record is rough.",
      "UofA student in T6G. First car insurance: $3,200. I drive a 2012 Corolla.",
      "Wawanesa was $200 less than Intact. Should've switched years ago.",
      "Everyone I know is seeing 10-20% increases. Seems to be the new normal.",
      "Moved from BC. Insurance is more expensive here. Didn't expect that.",
    ],
  },
  {
    name: "Winnipeg",
    fsas: ["R3C", "R3B", "R2L"],
    count: 5,
    pctRange: [4, 14], pctMedian: 9,
    sentimentWeights: [0.30, 0.70, 0.90, 0.98, 1.0],
    actionWeights: [0.60, 0.85, 0.95, 1.0],
    providers: ["MPI", "MPI", "MPI", "MPI", "MPI"],
    verifiedRate: 0.20,
    cleanRecordRate: 0.80,
    insuranceAutoRate: 0.90,
    prevPremiumRange: [1000, 1800],
    displayPrefix: "Driver in",
    comments: [
      "MPI went up again. At least it's not as bad as Ontario.",
      "Can't switch, MPI is MPI. +9% isn't the end of the world.",
      "Manitoba has it good compared to the rest of Canada. Still annoying though.",
      "Public insurance keeps it controlled. Grateful for that.",
      "+6%. I'll take it. My cousin in Brampton just told me his rate. I'm fine.",
    ],
  },
  {
    name: "Halifax",
    fsas: ["B3H", "B3K", "B3L"],
    count: 4,
    pctRange: [8, 20], pctMedian: 14,
    sentimentWeights: [0, 0.20, 0.60, 0.90, 1.0],
    actionWeights: [0.35, 0.65, 0.85, 1.0],
    providers: ["Co-operators", "Intact", "Wawanesa", "TD Insurance"],
    verifiedRate: 0.25,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.75,
    prevPremiumRange: [1200, 2400],
    displayPrefix: "Driver in",
    comments: [
      "Moved from Toronto to Halifax. Insurance dropped 40%. Same car, same record.",
      "Halifax is creeping up but still way more reasonable than Ontario.",
      "Co-operators bumped me 14%. Not terrible but not great either.",
      "Home insurance up 18%. Climate claims driving it apparently.",
    ],
  },
  {
    name: "Rest of Canada",
    fsas: ["S4P", "E1C", "A1B", "C1A", "X0E", "Y1A"],
    count: 16,
    pctRange: [5, 20], pctMedian: 12,
    sentimentWeights: [0.10, 0.35, 0.70, 0.90, 1.0],
    actionWeights: [0.35, 0.65, 0.85, 1.0],
    providers: ["Co-operators", "Intact", "Wawanesa", "TD Insurance", "SGI", "Desjardins"],
    verifiedRate: 0.20,
    cleanRecordRate: 0.75,
    insuranceAutoRate: 0.75,
    prevPremiumRange: [1000, 2400],
    displayPrefix: "Driver in",
    comments: [
      "Small town Saskatchewan. SGI went up 8%. Could be worse.",
      "Rural address, zero crime, and I'm paying more than I'd expect.",
      "New Brunswick isn't cheap for insurance. +16% this year.",
      "St. John's rates are climbing. Weather claims driving it.",
      "PEI is tiny but insurance still hurts. +12%.",
      "Yellowknife. Everything costs more up here, insurance included.",
      "Whitehorse. Limited providers. Take what you can get.",
      "Saskatoon. SGI is fine. +7% isn't terrible.",
      "Rate went down 2%. I'll take any win at this point.",
      "Moved from the city. Rates dropped. Finally a perk of rural living.",
      "Small town New Brunswick. +14%. Expected less honestly.",
      "Newfoundland drivers getting squeezed. +18% average here it seems.",
      "PEI has like 3 providers. Not much competition.",
      "Northwest Territories. Just grateful someone will insure up here.",
      "Called my broker in Moncton. She said everyone's up this year.",
      "Regina. SGI keeps it reasonable. +9% is manageable.",
    ],
  },
];

// ─── Seeded PRNG ─────────────────────────────────────────────────────
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return s / 2147483647;
  };
}

// ─── Weighted random from cumulative distribution ────────────────────
function weightedPick<T>(items: T[], weights: number[], roll: number): T {
  for (let i = 0; i < weights.length; i++) {
    if (roll < weights[i]) return items[i];
  }
  return items[items.length - 1];
}

// ─── Generate percentage with spread ─────────────────────────────────
function biasedPct(rand: () => number, min: number, max: number, median: number): number {
  // 20% forced upper tail, 20% lower tail, 60% center mass
  const r = rand();
  if (r < 0.20) {
    // Upper tail — median to max
    return Math.round(median + rand() * (max - median));
  }
  if (r < 0.35) {
    // Lower tail — min to median
    return Math.round(min + rand() * (median - min));
  }
  // Center mass — triangular around median
  const r1 = rand();
  const r2 = rand();
  const spread = (max - min) * 0.4;
  const raw = median + (r1 + r2 - 1) * spread;
  return Math.round(Math.max(min, Math.min(max, raw)));
}

function generatePins(): Pin[] {
  const rand = seededRandom(42);
  const pins: Pin[] = [];
  let pinId = 1;

  const sentimentLabels: Pin["sentiment"][] = [1, 2, 3, 4, 5];
  const actionLabels: Pin["action"][] = ["Staying", "Considering switching", "Actively shopping", "Already switched"];

  for (const area of AREAS) {
    let commentIdx = 0;

    for (let i = 0; i < area.count; i++) {
      // Pick FSA from area's pool
      const fsa = area.fsas[Math.floor(rand() * area.fsas.length)];
      const coords = FSA_COORDINATES[fsa];
      if (!coords) continue;

      // Add jitter so pins in same FSA don't stack (±0.002 degrees)
      const jitterLat = (rand() - 0.5) * 0.004;
      const jitterLng = (rand() - 0.5) * 0.004;

      const pctChange = biasedPct(rand, area.pctRange[0], area.pctRange[1], area.pctMedian);

      const sentiment = weightedPick(sentimentLabels, area.sentimentWeights, rand());
      const action = weightedPick(actionLabels, area.actionWeights, rand());
      const provider = area.providers[Math.floor(rand() * area.providers.length)];

      const isAuto = rand() < area.insuranceAutoRate;
      const insuranceType: Pin["insuranceType"] = isAuto ? "Auto" : "Home";

      // Comment — cycle through area-specific comments
      const comment = area.comments[commentIdx % area.comments.length];
      commentIdx++;

      // Verified pins
      const verified = rand() < area.verifiedRate;
      let verifiedData: VerifiedData | undefined;
      if (verified) {
        const prevPremium = area.prevPremiumRange[0] +
          Math.floor(rand() * (area.prevPremiumRange[1] - area.prevPremiumRange[0]));
        const currPremium = Math.round(prevPremium * (1 + pctChange / 100));
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const startMonth = months[Math.floor(rand() * 12)];
        const yearRoll = rand();
        const startYear = yearRoll < 0.4 ? 2025 : 2026;
        verifiedData = {
          previousPremium: prevPremium,
          currentPremium: currPremium,
          policyPeriod: `${startMonth} ${startYear} – ${startMonth} ${startYear + 1}`,
        };
      }

      // Claims data (~65% of all pins)
      let atFaultClaims: 0 | 1 | 2 | 3 | undefined;
      let minorConvictions: 0 | 1 | 2 | 3 | undefined;
      let homeClaims: 0 | 1 | 2 | 3 | undefined;

      if (rand() < 0.65) {
        if (insuranceType === "Auto") {
          if (rand() < area.cleanRecordRate) {
            atFaultClaims = 0;
            minorConvictions = 0;
          } else {
            const subRoll = rand();
            if (subRoll < 0.60) {
              atFaultClaims = 0;
              minorConvictions = 1;
            } else if (subRoll < 0.85) {
              atFaultClaims = 1;
              minorConvictions = rand() < 0.6 ? 0 : 1;
            } else {
              atFaultClaims = (rand() < 0.5 ? 2 : 3) as 2 | 3;
              minorConvictions = (Math.floor(rand() * 2)) as 0 | 1;
            }
          }
        } else {
          if (rand() < 0.80) {
            homeClaims = 0;
          } else if (rand() < 0.75) {
            homeClaims = 1;
          } else {
            homeClaims = (rand() < 0.6 ? 2 : 3) as 2 | 3;
          }
        }
      }

      // Timestamp: random date in the last 90 days
      const daysAgo = Math.floor(rand() * 90);
      const ts = new Date(2026, 2, 22); // base date: 2026-03-22
      ts.setDate(ts.getDate() - daysAgo);

      const displayName = insuranceType === "Home"
        ? `Homeowner in ${fsa}`
        : `${area.displayPrefix} ${fsa}`;

      pins.push({
        id: `pin-${String(pinId).padStart(3, "0")}`,
        postalCode: fsa,
        coordinates: [coords[0] + jitterLat, coords[1] + jitterLng],
        insuranceType,
        provider,
        percentageChange: pctChange,
        sentiment,
        action,
        comment,
        verified,
        verifiedData,
        timestamp: ts,
        displayName,
        ...(atFaultClaims !== undefined && { atFaultClaims }),
        ...(minorConvictions !== undefined && { minorConvictions }),
        ...(homeClaims !== undefined && { homeClaims }),
      });

      pinId++;
    }
  }

  return pins;
}

export const samplePins: Pin[] = generatePins();
