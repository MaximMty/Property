import {
  latLonToWorldXZ,
  type RealTerrainField,
} from "./geo";

export type V3PlotStatus = "available" | "reserved" | "sold";
export type V3TimeOfDay = "morning" | "midday" | "sunset";
export type V3CameraPreset = "overview" | "plot-orbit" | "low-drone" | "top-down";

export interface RealMentawaiPlot {
  id: string;
  code: string;
  name: string;
  tagline: string;
  zone:
    | "Surf Frontage"
    | "Lagoon Peninsula"
    | "Sunset Beachfront"
    | "Reef Point"
    | "Coral Lagoon"
    | "Elevated Ridge";
  status: V3PlotStatus;
  areaSqm: number;
  priceUsd: number;
  pricePerSqm: number;
  frontageM: number;
  /** Exact real GPS coordinates [lat, lon] on Pulau Karangmajat, Mentawai */
  centerLatLon: [number, number];
  /** Exact verified real polygon corners [lat, lon][] on dry beaches / ridges */
  polygonLatLon: Array<[number, number]>;
  /** Compass angle (radians, 0 = South/+Z, +PI/2 = East/+X) facing the ocean */
  oceanFacingYaw: number;
  nearestSurfBreak: string;
  paddleDistance: string;
  sunsetAspect: string;
  titleStructure: string;
  buildEnvelope: string;
  description: string;
  highlights: string[];
  /** Optimal 3/4 drone fly-in offset in world units [dx, dy, dz] from plot center */
  orbitOffset: [number, number, number];
}

export interface MentawaiSurfBreak {
  id: string;
  name: string;
  waveType: string;
  skillLevel: string;
  latLon: [number, number];
  description: string;
}

export interface V3LightingPreset {
  id: V3TimeOfDay;
  label: string;
  localTime: string;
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
  oceanDeepColor: string;
  oceanHorizonColor: string;
  sunGlintColor: string;
  exposure: number;
  envPreset: "dawn" | "park" | "sunset";
}

export const KARANGMAJAT_OVERVIEW_CAMERA = {
  position: [-38, 405, 445] as [number, number, number],
  target: [-32, 0, 56] as [number, number, number],
};

export const V3_STATUS_STYLE: Record<
  V3PlotStatus,
  {
    label: string;
    hex: string;
    glowHex: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  available: {
    label: "Available",
    hex: "#10B981",
    glowHex: "#34D399",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  reserved: {
    label: "Reserved",
    hex: "#F59E0B",
    glowHex: "#FBBF24",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  sold: {
    label: "Sold",
    hex: "#64748B",
    glowHex: "#94A3B8",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    dotClass: "bg-slate-600",
  },
};

export const V3_LIGHTING_PRESETS: Record<V3TimeOfDay, V3LightingPreset> = {
  morning: {
    id: "morning",
    label: "Morning",
    localTime: "07:30 WIB",
    sunPosition: [420, 185, 95],
    sunColor: "#FFF1D6",
    sunIntensity: 2.4,
    hemiSky: "#C9E9FF",
    hemiGround: "#2C4739",
    hemiIntensity: 0.95,
    ambientIntensity: 0.42,
    fogColor: "#C5DFF0",
    fogNear: 520,
    fogFar: 1750,
    skyTurbidity: 3.4,
    skyRayleigh: 1.25,
    skyMieCoefficient: 0.0045,
    skyMieDirectionalG: 0.82,
    oceanDeepColor: "#082942",
    oceanHorizonColor: "#144D70",
    sunGlintColor: "#FFF5DF",
    exposure: 1.04,
    envPreset: "dawn",
  },
  midday: {
    id: "midday",
    label: "Midday",
    localTime: "12:30 WIB",
    sunPosition: [145, 440, 165],
    sunColor: "#FFFFFF",
    sunIntensity: 2.65,
    hemiSky: "#B8E3FF",
    hemiGround: "#294636",
    hemiIntensity: 1.05,
    ambientIntensity: 0.5,
    fogColor: "#BDDDF2",
    fogNear: 580,
    fogFar: 1900,
    skyTurbidity: 2.2,
    skyRayleigh: 0.85,
    skyMieCoefficient: 0.003,
    skyMieDirectionalG: 0.78,
    oceanDeepColor: "#072844",
    oceanHorizonColor: "#0E4B72",
    sunGlintColor: "#FFFFFF",
    exposure: 1.02,
    envPreset: "park",
  },
  sunset: {
    id: "sunset",
    label: "Golden Hour",
    localTime: "17:45 WIB",
    sunPosition: [-460, 74, 85],
    sunColor: "#FFAC66",
    sunIntensity: 2.5,
    hemiSky: "#F7BA92",
    hemiGround: "#262F38",
    hemiIntensity: 0.88,
    ambientIntensity: 0.36,
    fogColor: "#D9AE93",
    fogNear: 460,
    fogFar: 1650,
    skyTurbidity: 8.2,
    skyRayleigh: 2.75,
    skyMieCoefficient: 0.011,
    skyMieDirectionalG: 0.9,
    oceanDeepColor: "#081F36",
    oceanHorizonColor: "#1A3D58",
    sunGlintColor: "#FFD199",
    exposure: 1.08,
    envPreset: "sunset",
  },
};

/**
 * 4 Famous Real-World Mentawai Surf Breaks Encircling Pulau Karangmajat
 * Verified directly on Esri Wayback 64776 satellite reef breaks!
 */
export const KARANGMAJAT_SURF_BREAKS: MentawaiSurfBreak[] = [
  {
    id: "rifles",
    name: "Rifles",
    waveType: "World-Class Right-Hand Reef Barrel",
    skillLevel: "Expert",
    latLon: [-1.9224, 99.3174],
    description:
      "Considered one of the longest, most mechanical right-hand barrels on Earth — peeling directly along Karangmajat's southeast reef shelf.",
  },
  {
    id: "kandui-left",
    name: "Kandui Left (Nokandui)",
    waveType: "Fast Hollow Left-Hand Reef",
    skillLevel: "Expert",
    latLon: [-1.9296, 99.2932],
    description:
      "Iconic ultra-fast left reef barrel wrapping along the southwestern outer coral shelf.",
  },
  {
    id: "four-bobs",
    name: "4 Bobs",
    waveType: "Playful Right-Hand Reef",
    skillLevel: "Intermediate – Advanced",
    latLon: [-1.9052, 99.3105],
    description:
      "Consistent rippable right-hander breaking in the turquoise channel beside Pulau Kandui islet.",
  },
  {
    id: "baby-kandui",
    name: "Baby Kandui",
    waveType: "Fun Peak & Shoulder Left",
    skillLevel: "All Levels",
    latLon: [-1.9032, 99.2904],
    description:
      "User-friendly northwest reef peak ideal for long sessions and warm-ups before bigger swells.",
  },
];

/**
 * 7 Curated Demo Land Parcels Placed on Visually Verified Real Beaches & Ridges
 * of Pulau Karangmajat (1°54'52"S, 99°18'09"E), Mentawai Islands.
 */
export const KARANGMAJAT_PLOTS: RealMentawaiPlot[] = [
  {
    id: "KM-01",
    code: "KM-01",
    name: "Rifles Point Oceanfront",
    tagline: "Direct white-sand frontage overlooking the legendary Rifles right-hander",
    zone: "Surf Frontage",
    status: "available",
    areaSqm: 3400,
    priceUsd: 690000,
    pricePerSqm: 203,
    frontageM: 74,
    centerLatLon: [-1.9184, 99.3122],
    polygonLatLon: [
      [-1.9175, 99.3114],
      [-1.9174, 99.3126],
      [-1.9193, 99.3130],
      [-1.9194, 99.3119],
    ],
    oceanFacingYaw: Math.PI * 0.44,
    nearestSurfBreak: "Rifles (Right-Hand Barrel)",
    paddleDistance: "320m paddle across crystal turquoise reef",
    sunsetAspect: "105° ESE · Sunrise Ocean & Southeast Reef Views",
    titleStructure: "PT PMA / HGB Foreign-Accessible Title Structure",
    buildEnvelope: "35% Coverage · Up to 2 Storeys + Cantilevered Pool",
    description:
      "Rare trophy beachfront positioned directly inside the southeast curve facing Rifles — one of the most celebrated waves in the Mentawai archipelago. Clean white coral sand frontage backed by mature tropical palms.",
    highlights: [
      "Direct sightline straight into the Rifles barrel section",
      "74 meters of pristine east-facing white coral sand beach",
      "Sheltered inner sandbar cove immediately to the south",
      "Ready for off-grid solar + rainwater luxury villa build via BuildView",
    ],
    orbitOffset: [34, 24, 28],
  },
  {
    id: "KM-02",
    code: "KM-02",
    name: "North Lagoon Peninsula",
    tagline: "Iconic curved northern headland wrapping turquoise lagoon & outer reef",
    zone: "Lagoon Peninsula",
    status: "available",
    areaSqm: 4200,
    priceUsd: 840000,
    pricePerSqm: 200,
    frontageM: 118,
    centerLatLon: [-1.9011, 99.3034],
    polygonLatLon: [
      [-1.9001, 99.3025],
      [-1.9006, 99.3042],
      [-1.9022, 99.3043],
      [-1.9021, 99.3027],
    ],
    oceanFacingYaw: Math.PI * 0.78,
    nearestSurfBreak: "4 Bobs & Northern Reef Channel",
    paddleDistance: "4 min tender to 4 Bobs & Pulau Kandui islet",
    sunsetAspect: "270° Panoramic North Reef & Sheltered Bay Views",
    titleStructure: "PT PMA / HGB Foreign-Accessible Title Structure",
    buildEnvelope: "30% Coverage · Flagship Multi-Pavilion Estate",
    description:
      "Flagship 4,200 m² peninsula crowning the northern arc of Pulau Karangmajat. Enjoys dual waterfront — calm turquoise anchorage in the sheltered northern bay on one side and sparkling coral reef shallows to the northeast.",
    highlights: [
      "Largest flagship headland parcel on Pulau Karangmajat (4,200 m²)",
      "Protected calm boat mooring lagoon on the inner spit",
      "Unobstructed sightlines toward Pulau Kandui coral islet",
      "Ideal site for a boutique 5-bedroom estate or private surf sanctuary",
    ],
    orbitOffset: [36, 26, -34],
  },
  {
    id: "KM-03",
    code: "KM-03",
    name: "West Sunset Beachfront",
    tagline: "Unobstructed Indian Ocean sunset beach along the sweeping west coast",
    zone: "Sunset Beachfront",
    status: "available",
    areaSqm: 3100,
    priceUsd: 595000,
    pricePerSqm: 192,
    frontageM: 68,
    centerLatLon: [-1.9181, 99.2936],
    polygonLatLon: [
      [-1.9171, 99.2931],
      [-1.9171, 99.2943],
      [-1.9191, 99.2944],
      [-1.9191, 99.2931],
    ],
    oceanFacingYaw: -Math.PI * 0.5,
    nearestSurfBreak: "Kandui Left & Outer West Reef",
    paddleDistance: "3 min boat hop south to Kandui Left",
    sunsetAspect: "270° Pure West · Unobstructed Indian Ocean Sunsets",
    titleStructure: "PT PMA / HGB Foreign-Accessible Title Structure",
    buildEnvelope: "40% Coverage · 3–4 Bedroom Beachfront Residence",
    description:
      "Sweeping west-facing powder-white beachfront staring directly across the open Indian Ocean. Level coastal palm grove makes construction logistics seamless while delivering golden equatorial sunsets 365 days a year.",
    highlights: [
      "True 270° due-west sunset exposure over open Indian Ocean",
      "68 meters of continuous white-sand beachfront",
      "Shallow coral reef shelf right offshore for snorkeling & paddling",
      "Flat buildable coastal topography lowers foundation cost",
    ],
    orbitOffset: [-38, 24, 22],
  },
  {
    id: "KM-04",
    code: "KM-04",
    name: "Kandui Left South Point",
    tagline: "Southern reef arc looking across the turquoise shelf toward Kandui Left",
    zone: "Reef Point",
    status: "reserved",
    areaSqm: 2850,
    priceUsd: 540000,
    pricePerSqm: 189,
    frontageM: 64,
    centerLatLon: [-1.9290, 99.3015],
    polygonLatLon: [
      [-1.9284, 99.3005],
      [-1.9284, 99.3025],
      [-1.9296, 99.3024],
      [-1.9296, 99.3006],
    ],
    oceanFacingYaw: 0.05,
    nearestSurfBreak: "Kandui Left (Nokandui)",
    paddleDistance: "Direct view along southern reef wall to Kandui Left",
    sunsetAspect: "205° SSW · Wide Open Indian Ocean Swell Horizon",
    titleStructure: "PT PMA / HGB Foreign-Accessible Title Structure",
    buildEnvelope: "35% Coverage · Elevated Timber & Stone Surf Villa",
    description:
      "Commanding southern beachfront positioned at the widest sweep of Karangmajat's turquoise coral reef. Currently held under 14-day buyer due diligence — register for priority backup notification.",
    highlights: [
      "Panoramic southern Indian Ocean swell watching deck potential",
      "Curved white-sand cove framed by lush coastal vegetation",
      "Minutes to both Kandui Left (west) and Rifles (east)",
      "Priority waitlist open for secondary reservation",
    ],
    orbitOffset: [16, 24, 38],
  },
  {
    id: "KM-05",
    code: "KM-05",
    name: "East Coral Cove",
    tagline: "Tranquil turquoise channel beachfront directly opposite Pulau Kandui islet",
    zone: "Coral Lagoon",
    status: "available",
    areaSqm: 2600,
    priceUsd: 465000,
    pricePerSqm: 179,
    frontageM: 58,
    centerLatLon: [-1.9092, 99.3046],
    polygonLatLon: [
      [-1.9082, 99.3037],
      [-1.9081, 99.3048],
      [-1.9102, 99.3056],
      [-1.9104, 99.3044],
    ],
    oceanFacingYaw: Math.PI * 0.36,
    nearestSurfBreak: "4 Bobs Reef Break",
    paddleDistance: "5 min paddle / 2 min boat to 4 Bobs",
    sunsetAspect: "75° ENE · Morning Sun Over Pulau Kandui Coral Islet",
    titleStructure: "PT PMA / HGB Foreign-Accessible Title Structure",
    buildEnvelope: "40% Coverage · Family Lagoon Residence or Boutique Villa",
    description:
      "Protected east-facing beach looking directly across calm turquoise shallows toward the jewel-like Pulau Kandui islet. Effortless swimming, paddleboarding, and calm-water boat access right from your lawn.",
    highlights: [
      "Postcard view directly across the turquoise channel to Pulau Kandui",
      "Calm protected swimming cove ideal for families & yacht tenders",
      "Direct access to 4 Bobs and central Playgrounds surf zone",
      "Attractive entry valuation ($179/m²) for direct beachfront",
    ],
    orbitOffset: [38, 23, -16],
  },
  {
    id: "KM-06",
    code: "KM-06",
    name: "Northwest Palm Beach",
    tagline: "Untouched white-sand bay steps from Baby Kandui & northwest reef swells",
    zone: "Sunset Beachfront",
    status: "available",
    areaSqm: 2950,
    priceUsd: 515000,
    pricePerSqm: 175,
    frontageM: 62,
    centerLatLon: [-1.9052, 99.2948],
    polygonLatLon: [
      [-1.9042, 99.2942],
      [-1.9044, 99.2956],
      [-1.9062, 99.2952],
      [-1.9060, 99.2939],
    ],
    oceanFacingYaw: -Math.PI * 0.56,
    nearestSurfBreak: "Baby Kandui",
    paddleDistance: "380m paddle to Baby Kandui reef peak",
    sunsetAspect: "290° WNW · Golden Evening Light & Playgrounds Horizon",
    titleStructure: "PT PMA / HGB Foreign-Accessible Title Structure",
    buildEnvelope: "40% Coverage · Private Eco-Luxury Surf Compound",
    description:
      "Secluded northwest beachfront nestled beneath dense coastal palms along Karangmajat's scenic west bay. Direct views across the turquoise reef toward Baby Kandui and the outer Mentawai strait.",
    highlights: [
      "Direct frontage overlooking Baby Kandui's consistent reef peak",
      "Lush mature coconut grove providing natural shade & privacy",
      "Ideal positioning for sunset dining decks facing WNW",
      "Best beachfront value per square meter on the island ($175/m²)",
    ],
    orbitOffset: [-38, 24, -22],
  },
  {
    id: "KM-07",
    code: "KM-07",
    name: "Central Ridge Sanctuary",
    tagline: "Elevated rainforest plateau — Sold & actively monitored via BuildView",
    zone: "Elevated Ridge",
    status: "sold",
    areaSqm: 3800,
    priceUsd: 480000,
    pricePerSqm: 126,
    frontageM: 80,
    centerLatLon: [-1.9117, 99.2998],
    polygonLatLon: [
      [-1.9108, 99.2989],
      [-1.9108, 99.3007],
      [-1.9125, 99.3007],
      [-1.9125, 99.2989],
    ],
    oceanFacingYaw: Math.PI * 0.25,
    nearestSurfBreak: "Central Access to All 4 Island Breaks",
    paddleDistance: "Short island trail to both East Lagoon & West Beach",
    sunsetAspect: "360° Elevated Rainforest Canopy & Sea-Breeze Ridge",
    titleStructure: "Sold · Active Villa Construction Monitored in BuildView",
    buildEnvelope: "35% Coverage · Custom 4BR Architectural Sanctuary",
    description:
      "Acquired by an international buyer building a custom elevated glass-and-ironwood retreat. Every room, checklist, and daily site photograph is monitored remotely from abroad via the BuildView Owner Portal.",
    highlights: [
      "Sold — live demonstration of BuildView remote island construction",
      "Elevated ridge captures natural cooling Indian Ocean trade winds",
      "Surrounded by untouched primary Mentawai rainforest canopy",
      "Inquire about comparable available beachfront parcels KM-01–KM-06",
    ],
    orbitOffset: [32, 28, 30],
  },
];

export function getV3PlotCamera(
  plot: RealMentawaiPlot,
  preset: V3CameraPreset,
  terrainField: RealTerrainField
): { position: [number, number, number]; target: [number, number, number] } {
  if (preset === "overview") {
    return KARANGMAJAT_OVERVIEW_CAMERA;
  }

  const [tx, tz] = latLonToWorldXZ(plot.centerLatLon[0], plot.centerLatLon[1]);
  const ty = Math.max(0.25, terrainField.sampleWorldY(tx, tz));

  if (preset === "top-down") {
    return {
      position: [tx + 2, ty + 56, tz + 8],
      target: [tx, ty, tz],
    };
  }

  if (preset === "low-drone") {
    // Low cinematic coastal drone framing the parcel, 3D villa, white sand beach & outer reef
    const fwdX = Math.sin(plot.oceanFacingYaw);
    const fwdZ = Math.cos(plot.oceanFacingYaw);
    const rightX = Math.cos(plot.oceanFacingYaw);
    const rightZ = -Math.sin(plot.oceanFacingYaw);

    return {
      position: [
        tx - fwdX * 26 + rightX * 18,
        ty + 15.5,
        tz - fwdZ * 26 + rightZ * 18,
      ],
      target: [tx + fwdX * 12, Math.max(0.2, ty - 0.5), tz + fwdZ * 12],
    };
  }

  // Default plot-orbit: crisp angled aerial inspection ready for full 360° orbit
  const [ox, oy, oz] = plot.orbitOffset;
  return {
    position: [tx + ox, ty + oy, tz + oz],
    target: [tx, ty + 0.6, tz],
  };
}
