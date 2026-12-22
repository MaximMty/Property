import { getTerrainHeight, PLOT_GEOMETRIES } from "./terrain";

export type PlotStatus = "available" | "reserved" | "sold";
export type TimeOfDay = "morning" | "midday" | "sunset";
export type CameraPreset = "overview" | "plot-orbit" | "eye-level" | "top-down";

export interface MentawaiPlot {
  id: string;
  code: string;
  name: string;
  tagline: string;
  zone:
    | "Beachfront"
    | "Lagoon Front"
    | "Cliffside Ridge"
    | "Waterfront Peninsula"
    | "Jungle Canopy";
  status: PlotStatus;
  areaSqm: number;
  priceUsd: number;
  pricePerSqm: number;
  elevationM: number;
  frontageM: number;
  sunsetAspect: string;
  surfProximity: string;
  titleType: string;
  maxBuildCoverage: string;
  description: string;
  highlights: string[];
  polygon: Array<[number, number]>;
  center: [number, number];
  villaOrientation: number;
  cameraOrbitOffset: [number, number, number];
  eyeLevelLookDir: [number, number, number];
}

export const ISLAND_OVERVIEW_CAMERA = {
  position: [8, 72, 92] as [number, number, number],
  target: [0, 2, 2] as [number, number, number],
};

export const PLOT_STATUS_STYLE: Record<
  PlotStatus,
  {
    label: string;
    hex: string;
    hoverHex: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  available: {
    label: "Available",
    hex: "#10B981",
    hoverHex: "#34D399",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  reserved: {
    label: "Reserved",
    hex: "#F59E0B",
    hoverHex: "#FBBF24",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  sold: {
    label: "Sold",
    hex: "#64748B",
    hoverHex: "#475569",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    dotClass: "bg-slate-600",
  },
};

export interface LightingPreset {
  id: TimeOfDay;
  label: string;
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambientIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  skyTurbidity: number;
  skyRayleigh: number;
  skyMieCoefficient: number;
  skyMieDirectionalG: number;
  deepWaterColor: string;
  midWaterColor: string;
  shallowWaterColor: string;
  sunGlintColor: string;
  envPreset: "dawn" | "park" | "sunset";
}

export const TIME_OF_DAY_CONFIGS: Record<TimeOfDay, LightingPreset> = {
  morning: {
    id: "morning",
    label: "Morning",
    sunPosition: [110, 54, 42],
    sunColor: "#FFF3DC",
    sunIntensity: 2.35,
    hemiSky: "#C4E6FF",
    hemiGround: "#3B5946",
    hemiIntensity: 0.9,
    ambientIntensity: 0.35,
    fogColor: "#D8EEFA",
    fogNear: 155,
    fogFar: 420,
    skyTurbidity: 3.2,
    skyRayleigh: 1.15,
    skyMieCoefficient: 0.004,
    skyMieDirectionalG: 0.82,
    deepWaterColor: "#063A59",
    midWaterColor: "#0D7D99",
    shallowWaterColor: "#48DFD0",
    sunGlintColor: "#FFF6E3",
    envPreset: "dawn",
  },
  midday: {
    id: "midday",
    label: "Midday",
    sunPosition: [46, 128, 52],
    sunColor: "#FFFFFF",
    sunIntensity: 2.7,
    hemiSky: "#A8DCFF",
    hemiGround: "#31523D",
    hemiIntensity: 1.0,
    ambientIntensity: 0.4,
    fogColor: "#CBE9FA",
    fogNear: 170,
    fogFar: 460,
    skyTurbidity: 2.0,
    skyRayleigh: 0.8,
    skyMieCoefficient: 0.003,
    skyMieDirectionalG: 0.78,
    deepWaterColor: "#053B62",
    midWaterColor: "#0A87A8",
    shallowWaterColor: "#3EE6D6",
    sunGlintColor: "#FFFFFF",
    envPreset: "park",
  },
  sunset: {
    id: "sunset",
    label: "Golden Hour",
    sunPosition: [-125, 19, 28],
    sunColor: "#FFAD6B",
    sunIntensity: 2.55,
    hemiSky: "#F7B58D",
    hemiGround: "#2C353B",
    hemiIntensity: 0.82,
    ambientIntensity: 0.28,
    fogColor: "#E8B99B",
    fogNear: 145,
    fogFar: 410,
    skyTurbidity: 7.5,
    skyRayleigh: 2.6,
    skyMieCoefficient: 0.012,
    skyMieDirectionalG: 0.9,
    deepWaterColor: "#0B2945",
    midWaterColor: "#145D78",
    shallowWaterColor: "#4AB9B8",
    sunGlintColor: "#FFD199",
    envPreset: "sunset",
  },
};

function findGeometry(id: string) {
  const g = PLOT_GEOMETRIES.find((p) => p.id === id);
  if (!g) throw new Error(`Missing plot geometry for ${id}`);
  return g;
}

const g1 = findGeometry("M-01");
const g2 = findGeometry("M-02");
const g3 = findGeometry("M-03");
const g4 = findGeometry("M-04");
const g5 = findGeometry("M-05");
const g6 = findGeometry("M-06");
const g7 = findGeometry("M-07");

export const MENTAWAI_PLOTS: MentawaiPlot[] = [
  {
    id: "M-01",
    code: "M-01",
    name: "Hollow Point Oceanfront",
    tagline: "Direct white-sand frontage facing the outer Mentawai reef break",
    zone: "Beachfront",
    status: "available",
    areaSqm: 2450,
    priceUsd: 485000,
    pricePerSqm: 198,
    elevationM: 6,
    frontageM: 44,
    sunsetAspect: "265° West · Unobstructed Indian Ocean Sunset",
    surfProximity: "90m paddle to Hollow Point outer reef",
    titleType: "HGB / Foreign-Friendly PT PMA Structure",
    maxBuildCoverage: "40% · Up to 2 Storeys + 18m Infinity Pool",
    description:
      "Prime west-facing beachfront parcel nestled in a palm-fringed ivory sand cove. Gently terraced above high tide with direct paddle-out access to consistent Mentawai right-hand reef swells and dramatic golden-hour horizons.",
    highlights: [
      "44 meters of private powder-white beachfront",
      "Direct sightline to outer coral reef surf break",
      "Underground solar micro-grid & rainwater tie-in ready",
      "Pre-approved 4-bedroom architectural villa envelope",
    ],
    polygon: g1.polygon,
    center: [g1.cx, g1.cz],
    villaOrientation: -Math.PI * 0.68,
    cameraOrbitOffset: [-24, 15, 22],
    eyeLevelLookDir: [-36, -1.5, 16],
  },
  {
    id: "M-02",
    code: "M-02",
    name: "Coral Lagoon Sanctuary",
    tagline: "Calm crystal-turquoise swimming lagoon steps from the private pier",
    zone: "Lagoon Front",
    status: "available",
    areaSqm: 1850,
    priceUsd: 340000,
    pricePerSqm: 184,
    elevationM: 5,
    frontageM: 38,
    sunsetAspect: "215° SW · Shimmering Lagoon & Bay Views",
    surfProximity: "2 min boat transfer from adjacent arrival jetty",
    titleType: "HGB / Foreign-Friendly PT PMA Structure",
    maxBuildCoverage: "45% · Family Residence or Boutique 3BR Villa",
    description:
      "Flat, effortless beachfront building plot facing our protected southern turquoise lagoon. Ideal for families and yacht owners seeking calm year-round swimming, paddleboarding, and immediate access to the estate boat jetty.",
    highlights: [
      "Protected turquoise lagoon ideal for swimming & kayaking",
      "65m stroll to the private timber arrival jetty",
      "Level coastal terrain minimizes foundation earthworks",
      "High rental yield zone for luxury surf-retreat villas",
    ],
    polygon: g2.polygon,
    center: [g2.cx, g2.cz],
    villaOrientation: 0.08,
    cameraOrbitOffset: [-6, 15, 28],
    eyeLevelLookDir: [6, -1.2, 32],
  },
  {
    id: "M-03",
    code: "M-03",
    name: "Cliffside Ridge Estate",
    tagline: "Signature elevated headland with 270° turquoise reef panorama",
    zone: "Cliffside Ridge",
    status: "available",
    areaSqm: 3200,
    priceUsd: 620000,
    pricePerSqm: 194,
    elevationM: 25,
    frontageM: 56,
    sunsetAspect: "270° Full Horizon & Sunrise-to-Sunset Panorama",
    surfProximity: "Private coastal path down to bay & boat launch",
    titleType: "HGB / Foreign-Friendly PT PMA Structure",
    maxBuildCoverage: "35% · Flagship Multi-Pavilion Estate",
    description:
      "The largest flagship landholding on the island's sculpted eastern ridge. Perched 25 meters above sea level to capture cooling Indian Ocean trade winds and sweeping 270-degree views across both turquoise coves and outer coral reefs.",
    highlights: [
      "Largest estate parcel (3,200 m²) with dramatic cliff drop",
      "Commanding 270° views over lagoon, jungle & outer reef",
      "Naturally cooled by elevated coastal sea breezes",
      "Designed for a cantilevered infinity-edge flagship villa",
    ],
    polygon: g3.polygon,
    center: [g3.cx, g3.cz],
    villaOrientation: Math.PI * 0.48,
    cameraOrbitOffset: [26, 17, 16],
    eyeLevelLookDir: [42, -5.0, 2],
  },
  {
    id: "M-04",
    code: "M-04",
    name: "Emerald Palm Cove",
    tagline: "Secluded southeast beachfront tucked inside mature coconut palms",
    zone: "Beachfront",
    status: "reserved",
    areaSqm: 2100,
    priceUsd: 410000,
    pricePerSqm: 195,
    elevationM: 7,
    frontageM: 36,
    sunsetAspect: "170° South · Morning Sun & Turquoise Cove",
    surfProximity: "3 min buggy or boat ride to main surf breaks",
    titleType: "HGB / Foreign-Friendly PT PMA Structure",
    maxBuildCoverage: "40% · Turnkey 3-Bedroom Beach Villa",
    description:
      "Intimate palm-canopied sanctuary overlooking the eastern turquoise bay. Currently reserved under 14-day due diligence — join the priority waitlist to receive immediate notice if released.",
    highlights: [
      "Mature swaying coconut grove lining private sandy bay",
      "Sheltered eastern exposure for tranquil sunrise mornings",
      "Direct coastal path access to lagoon jetty",
      "Waitlist priority available for backup reservation",
    ],
    polygon: g4.polygon,
    center: [g4.cx, g4.cz],
    villaOrientation: Math.PI * 0.22,
    cameraOrbitOffset: [22, 15, 24],
    eyeLevelLookDir: [22, -1.5, 28],
  },
  {
    id: "M-05",
    code: "M-05",
    name: "Sunset Point Peninsula",
    tagline: "Iconic west-facing promontory with dual-aspect ocean drama",
    zone: "Waterfront Peninsula",
    status: "available",
    areaSqm: 2900,
    priceUsd: 575000,
    pricePerSqm: 198,
    elevationM: 14,
    frontageM: 68,
    sunsetAspect: "285° WNW · Front-Row Indian Ocean Sunsets",
    surfProximity: "Overlooks western reef swells directly below",
    titleType: "HGB / Foreign-Friendly PT PMA Structure",
    maxBuildCoverage: "35% · Iconic Architectural Promontory Villa",
    description:
      "A rare trophy promontory jutting toward the open Indian Ocean. Surrounded on two sides by crashing turquoise reef water and coastal limestone formations, offering unrivaled sunset drama and complete privacy.",
    highlights: [
      "68 meters of wrapping waterfront peninsula perimeter",
      "Unrivaled front-row Mentawai sunset orientation",
      "Elevated limestone headland with natural privacy",
      "Ideal showcase canvas for glass-and-teak architecture",
    ],
    polygon: g5.polygon,
    center: [g5.cx, g5.cz],
    villaOrientation: -Math.PI * 0.78,
    cameraOrbitOffset: [-26, 17, -18],
    eyeLevelLookDir: [-38, -2.5, -14],
  },
  {
    id: "M-06",
    code: "M-06",
    name: "Canopy Hillside Retreat",
    tagline: "Elevated rainforest sanctuary with framed turquoise lagoon vistas",
    zone: "Jungle Canopy",
    status: "available",
    areaSqm: 1600,
    priceUsd: 245000,
    pricePerSqm: 153,
    elevationM: 28,
    frontageM: 32,
    sunsetAspect: "240° WSW · Filtered Canopy Sunsets & Bay Views",
    surfProximity: "4 min buggy trail down to arrival jetty & beach",
    titleType: "HGB / Foreign-Friendly PT PMA Structure",
    maxBuildCoverage: "40% · Elevated Treehouse / Architectural Villa",
    description:
      "The most accessible entry into Mentawai luxury island ownership. Nestled high along the lush emerald ridge, surrounded by old-growth tropical flora with framed views down to the lagoon and sparkling reef.",
    highlights: [
      "Best price per m² ($153/m²) on the entire island",
      "28m elevation with panoramic over-canopy ocean glimpses",
      "Total privacy enveloped by untouched Mentawai rainforest",
      "Ideal for a 2–3 bedroom architectural wellness retreat",
    ],
    polygon: g6.polygon,
    center: [g6.cx, g6.cz],
    villaOrientation: 0.14,
    cameraOrbitOffset: [-14, 17, 24],
    eyeLevelLookDir: [6, -5.0, 44],
  },
  {
    id: "M-07",
    code: "M-07",
    name: "Twin Reef Residence",
    tagline: "Sold beachfront parcel — luxury villa actively tracked in BuildView",
    zone: "Beachfront",
    status: "sold",
    areaSqm: 2600,
    priceUsd: 520000,
    pricePerSqm: 200,
    elevationM: 8,
    frontageM: 48,
    sunsetAspect: "340° North · Turquoise Reef & Outer Island Views",
    surfProximity: "Steps to northern coral reef shelf",
    titleType: "Sold · Active Villa Construction via BuildView",
    maxBuildCoverage: "40% · 4BR Residence Currently Under Construction",
    description:
      "Acquired by an international owner from Stockholm. Construction of their custom 4-bedroom teak and limestone residence is actively underway and monitored room-by-room through the BuildView Owner Portal.",
    highlights: [
      "Sold — showcases real turnkey villa concept on-island",
      "Owner tracks every room & checklist remotely in BuildView",
      "Demonstrates architectural scale & density standards",
      "Ask our team for similar available beachfront Plot M-01",
    ],
    polygon: g7.polygon,
    center: [g7.cx, g7.cz],
    villaOrientation: Math.PI * 0.92,
    cameraOrbitOffset: [18, 16, -26],
    eyeLevelLookDir: [8, -1.8, -36],
  },
];

export function getPlotFocusTarget(plot: MentawaiPlot): [number, number, number] {
  const y = getTerrainHeight(plot.center[0], plot.center[1]);
  return [plot.center[0], Math.max(0.8, y + 1.0), plot.center[1]];
}

export function getPlotCameraPosition(
  plot: MentawaiPlot,
  preset: CameraPreset
): { position: [number, number, number]; target: [number, number, number] } {
  const [tx, ty, tz] = getPlotFocusTarget(plot);

  if (preset === "overview") {
    return ISLAND_OVERVIEW_CAMERA;
  }

  if (preset === "top-down") {
    return {
      position: [tx + 1.5, ty + 36, tz + 6],
      target: [tx, ty, tz],
    };
  }

  if (preset === "eye-level") {
    // Stand unobstructed on the ocean-facing terrace looking straight across the infinity pool
    // out to the Mentawai ocean & horizon. Elevated ridge plots stand on the upper master balcony
    // so buyers enjoy sweeping over-canopy turquoise ocean panoramas.
    const baseY = getTerrainHeight(plot.center[0], plot.center[1]);
    const theta = plot.villaOrientation;
    const fwdX = Math.sin(theta);
    const fwdZ = Math.cos(theta);
    const rightX = Math.cos(theta);
    const rightZ = -Math.sin(theta);
    const isElevatedRidge = plot.elevationM >= 20;

    const camX = plot.center[0] + rightX * (isElevatedRidge ? -1.4 : -2.2) + fwdX * (isElevatedRidge ? 2.6 : 1.85);
    const camY = Math.max(2.6, baseY + (isElevatedRidge ? 5.2 : 2.45));
    const camZ = plot.center[1] + rightZ * (isElevatedRidge ? -1.4 : -2.2) + fwdZ * (isElevatedRidge ? 2.6 : 1.85);

    const lookX = plot.center[0] + rightX * 1.4 + fwdX * 48;
    const lookY = Math.max(0.2, baseY - (isElevatedRidge ? 4.8 : 0.6));
    const lookZ = plot.center[1] + rightZ * 1.4 + fwdZ * 48;

    return {
      position: [camX, camY, camZ],
      target: [lookX, lookY, lookZ],
    };
  }

  // Default plot-orbit: dramatic angled closeup ready for full 360° orbit inspection
  const [ox, oy, oz] = plot.cameraOrbitOffset;
  return {
    position: [tx + ox, ty + oy, tz + oz],
    target: [tx, ty, tz],
  };
}
