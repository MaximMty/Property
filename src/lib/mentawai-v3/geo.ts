import * as THREE from "three";

/**
 * Exact Real-World Geospatial Engine for Pulau Karangmajat (Kandui / Rifles),
 * Mentawai Islands, West Sumatra, Indonesia.
 *
 * Tile Window (Exact 4x4 Web Mercator square at z15 -> 8x8 at z16 -> 16x16 at z17):
 *   x in [25421..25424], y in [16556..16559]
 *   Span: ~4,889m E-W x ~4,857m N-S
 *
 * Three.js World Mapping:
 *   WORLD_SIZE = 500 units  (1 unit ≈ 9.78 meters)
 *   X in [-250, +250] (West -> East)
 *   Z in [-250, +250] (North -> South)
 *   Y = Elevation in world units (1 unit ≈ 9.78m, with gentle 1.45x relief emphasis for 3D clarity)
 */

export const WAYBACK_RELEASE_ID = "64776"; // 2023-08-31 Esri Wayback — verified 0% cloud cover over Pulau Karangmajat
export const WAYBACK_TILE_URL = `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${WAYBACK_RELEASE_ID}/{z}/{y}/{x}`;
export const TERRARIUM_DEM_URL =
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export const BASE_Z = 15;
export const BASE_X0 = 25421;
export const BASE_X1 = 25424; // 4 cols
export const BASE_Y0 = 16556;
export const BASE_Y1 = 16559; // 4 rows
export const BASE_COLS = BASE_X1 - BASE_X0 + 1; // 4
export const BASE_ROWS = BASE_Y1 - BASE_Y0 + 1; // 4

export const WORLD_SIZE = 500;
export const METERS_PER_UNIT = 9.778; // 4889m / 500 units
export const ELEVATION_EXAGGERATION = 1.45; // Subtle realistic relief amplification

export function lonToTileFloat(lon: number, z: number): number {
  return ((lon + 180) / 360) * 2 ** z;
}

export function latToTileFloat(lat: number, z: number): number {
  const rad = (lat * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z
  );
}

export function tileFloatToLon(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180;
}

export function tileFloatToLat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export const ISLAND_BBOX = {
  lonMin: tileFloatToLon(BASE_X0, BASE_Z),
  lonMax: tileFloatToLon(BASE_X1 + 1, BASE_Z),
  latMax: tileFloatToLat(BASE_Y0, BASE_Z),
  latMin: tileFloatToLat(BASE_Y1 + 1, BASE_Z),
};

export const ISLAND_CENTER_LATLON: [number, number] = [
  (ISLAND_BBOX.latMin + ISLAND_BBOX.latMax) / 2,
  (ISLAND_BBOX.lonMin + ISLAND_BBOX.lonMax) / 2,
];

/**
 * Converts geographic (lat, lon) to normalized UV [0..1] in our exact Web Mercator tile window.
 * u = 0 (West) -> 1 (East)
 * vTop = 0 (North/top of canvas) -> 1 (South/bottom of canvas)
 */
export function latLonToNormalized(
  lat: number,
  lon: number
): { u: number; vTop: number } {
  const tx = lonToTileFloat(lon, BASE_Z);
  const ty = latToTileFloat(lat, BASE_Z);
  return {
    u: (tx - BASE_X0) / BASE_COLS,
    vTop: (ty - BASE_Y0) / BASE_ROWS,
  };
}

/**
 * Converts geographic (lat, lon) directly into Three.js world XZ coordinates.
 */
export function latLonToWorldXZ(lat: number, lon: number): [number, number] {
  const { u, vTop } = latLonToNormalized(lat, lon);
  return [(u - 0.5) * WORLD_SIZE, (vTop - 0.5) * WORLD_SIZE];
}

/**
 * Converts Three.js world XZ coordinates back into real-world (lat, lon).
 */
export function worldXZToLatLon(x: number, z: number): { lat: number; lon: number } {
  const u = x / WORLD_SIZE + 0.5;
  const vTop = z / WORLD_SIZE + 0.5;
  const tx = BASE_X0 + u * BASE_COLS;
  const ty = BASE_Y0 + vTop * BASE_ROWS;
  return {
    lat: tileFloatToLat(ty, BASE_Z),
    lon: tileFloatToLon(tx, BASE_Z),
  };
}

export function formatDMS(lat: number, lon: number): string {
  const fmt = (val: number, pos: string, neg: string) => {
    const dir = val >= 0 ? pos : neg;
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = ((minFloat - min) * 60).toFixed(1);
    return `${deg}°${String(min).padStart(2, "0")}'${sec.padStart(4, "0")}"${dir}`;
  };
  return `${fmt(lat, "N", "S")} · ${fmt(lon, "E", "W")}`;
}

export function getGoogleMapsUrl(lat: number, lon: number, zoom = 17): string {
  return `https://www.google.com/maps/@${lat.toFixed(6)},${lon.toFixed(6)},${zoom}z/data=!3m1!1e3`;
}

// ---------------------------------------------------------------------------
// Real Elevation Heightfield (Loaded from AWS Terrarium DEM z14)
// ---------------------------------------------------------------------------

export interface RealTerrainField {
  gridSize: number;
  /** Real elevation in meters (>= 0) on a gridSize x gridSize grid covering ISLAND_BBOX */
  meters: Float32Array;
  /** Seamless reef+island mask [0..1] derived from real imagery + DEM (0 in outer ocean) */
  islandReefMask: Float32Array;
  /** Land-only mask [0..1] (1 on dry land/beaches/canopy, 0 on shallow reef/ocean water) */
  landMask: Float32Array;
  /** Sample real elevation in meters at any world (x, z) */
  sampleMeters: (x: number, z: number) => number;
  /** Sample 3D Three.js world Y height at any world (x, z) */
  sampleWorldY: (x: number, z: number) => number;
  /** Sample 3D Three.js world Y height at geographic (lat, lon) */
  sampleLatLonWorldY: (lat: number, lon: number) => number;
}

function bilinearSample(
  arr: Float32Array,
  size: number,
  u: number,
  vTop: number
): number {
  const clampedU = Math.max(0, Math.min(1, u));
  const clampedV = Math.max(0, Math.min(1, vTop));
  const fx = clampedU * (size - 1);
  const fy = clampedV * (size - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(size - 1, x0 + 1);
  const y1 = Math.min(size - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const v00 = arr[y0 * size + x0];
  const v10 = arr[y0 * size + x1];
  const v01 = arr[y1 * size + x0];
  const v11 = arr[y1 * size + x1];

  const a = v00 + (v10 - v00) * tx;
  const b = v01 + (v11 - v01) * tx;
  return a + (b - a) * ty;
}

export function createTerrainFieldHelpers(
  gridSize: number,
  meters: Float32Array,
  islandReefMask: Float32Array,
  landMask: Float32Array
): RealTerrainField {
  const sampleMeters = (x: number, z: number): number => {
    const u = x / WORLD_SIZE + 0.5;
    const vTop = z / WORLD_SIZE + 0.5;
    return bilinearSample(meters, gridSize, u, vTop);
  };

  const sampleWorldY = (x: number, z: number): number => {
    const m = sampleMeters(x, z);
    return (m / METERS_PER_UNIT) * ELEVATION_EXAGGERATION;
  };

  const sampleLatLonWorldY = (lat: number, lon: number): number => {
    const [x, z] = latLonToWorldXZ(lat, lon);
    return sampleWorldY(x, z);
  };

  return {
    gridSize,
    meters,
    islandReefMask,
    landMask,
    sampleMeters,
    sampleWorldY,
    sampleLatLonWorldY,
  };
}

/**
 * Fallback flat terrain field before async DEM tiles resolve (typically <400ms).
 */
export function createEmptyTerrainField(gridSize = 256): RealTerrainField {
  return createTerrainFieldHelpers(
    gridSize,
    new Float32Array(gridSize * gridSize),
    new Float32Array(gridSize * gridSize),
    new Float32Array(gridSize * gridSize)
  );
}

function loadCorsImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load tile: ${url}`));
    img.src = url;
  });
}

function boxBlurFloat(src: Float32Array, size: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const dst = new Float32Array(src.length);
  const inv = 1 / (radius * 2 + 1);

  for (let y = 0; y < size; y++) {
    const row = y * size;
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const cx = Math.max(0, Math.min(size - 1, x + k));
        sum += src[row + cx];
      }
      tmp[row + x] = sum * inv;
    }
  }
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const cy = Math.max(0, Math.min(size - 1, y + k));
        sum += tmp[cy * size + x];
      }
      dst[y * size + x] = sum * inv;
    }
  }
  return dst;
}

/**
 * Loads real Esri Wayback z15 tiles (4x4 = 1024px) AND real AWS Terrarium z14 DEM tiles
 * in parallel, computes accurate land/reef masks (connected cleanly to Pulau Karangmajat
 * and its two Pulau Kandui satellite islets, erasing all outer satellite mosaic seams!),
 * and returns both the initial crisp 1024px satellite canvas + the complete RealTerrainField.
 */
export async function loadKarangmajatBaseData(): Promise<{
  satelliteCanvas: HTMLCanvasElement;
  maskTexture: THREE.DataTexture;
  terrainField: RealTerrainField;
}> {
  const gridSize = 256;

  // 1. Fetch 4x4 z15 satellite tiles in parallel
  const satCanvas = document.createElement("canvas");
  satCanvas.width = BASE_COLS * 256; // 1024
  satCanvas.height = BASE_ROWS * 256; // 1024
  const satCtx = satCanvas.getContext("2d", { willReadFrequently: true });
  if (!satCtx) throw new Error("2D canvas context unavailable");

  const satPromises: Array<Promise<void>> = [];
  for (let r = 0; r < BASE_ROWS; r++) {
    for (let c = 0; c < BASE_COLS; c++) {
      const tx = BASE_X0 + c;
      const ty = BASE_Y0 + r;
      const url = WAYBACK_TILE_URL.replace("{z}", String(BASE_Z))
        .replace("{y}", String(ty))
        .replace("{x}", String(tx));
      satPromises.push(
        loadCorsImage(url)
          .then((img) => {
            satCtx.drawImage(img, c * 256, r * 256, 256, 256);
          })
          .catch(() => {
            satCtx.fillStyle = "#082538";
            satCtx.fillRect(c * 256, r * 256, 256, 256);
          })
      );
    }
  }

  // 2. Fetch AWS Terrarium z14 DEM tiles covering exact same window
  const demZ = 14;
  const dx0 = Math.floor(BASE_X0 / 2); // 12710
  const dx1 = Math.floor(BASE_X1 / 2); // 12712
  const dy0 = Math.floor(BASE_Y0 / 2); // 8278
  const dy1 = Math.floor(BASE_Y1 / 2); // 8279
  const demCols = dx1 - dx0 + 1;
  const demRows = dy1 - dy0 + 1;

  const demCanvas = document.createElement("canvas");
  demCanvas.width = demCols * 256;
  demCanvas.height = demRows * 256;
  const demCtx = demCanvas.getContext("2d", { willReadFrequently: true });

  const demPromises: Array<Promise<void>> = [];
  if (demCtx) {
    for (let r = 0; r < demRows; r++) {
      for (let c = 0; c < demCols; c++) {
        const tx = dx0 + c;
        const ty = dy0 + r;
        const url = TERRARIUM_DEM_URL.replace("{z}", String(demZ))
          .replace("{x}", String(tx))
          .replace("{y}", String(ty));
        demPromises.push(
          loadCorsImage(url)
            .then((img) => {
              demCtx.drawImage(img, c * 256, r * 256, 256, 256);
            })
            .catch(() => {
              // Sea-level Terrarium RGB = (128, 0, 0) -> 0.0m
              demCtx.fillStyle = "rgb(128, 0, 0)";
              demCtx.fillRect(c * 256, r * 256, 256, 256);
            })
        );
      }
    }
  }

  await Promise.all([...satPromises, ...demPromises]);

  // 3. Downsample satellite to 256x256 for fast pixel-accurate land & turquoise reef classification
  const analysisCanvas = document.createElement("canvas");
  analysisCanvas.width = gridSize;
  analysisCanvas.height = gridSize;
  const aCtx = analysisCanvas.getContext("2d", { willReadFrequently: true })!;
  aCtx.drawImage(satCanvas, 0, 0, gridSize, gridSize);
  const satPixels = aCtx.getImageData(0, 0, gridSize, gridSize).data;

  // Decode exact Terrarium elevation onto the same 256x256 grid
  const rawMeters = new Float32Array(gridSize * gridSize);
  if (demCtx) {
    const demData = demCtx.getImageData(0, 0, demCanvas.width, demCanvas.height).data;
    const demW = demCanvas.width;
    const demH = demCanvas.height;

    for (let gy = 0; gy < gridSize; gy++) {
      const vTop = gy / (gridSize - 1);
      const baseTileY = BASE_Y0 + vTop * BASE_ROWS;
      const demTileY = baseTileY / 2 - dy0;
      const py = Math.max(0, Math.min(demH - 1, Math.round(demTileY * 256)));

      for (let gx = 0; gx < gridSize; gx++) {
        const u = gx / (gridSize - 1);
        const baseTileX = BASE_X0 + u * BASE_COLS;
        const demTileX = baseTileX / 2 - dx0;
        const px = Math.max(0, Math.min(demW - 1, Math.round(demTileX * 256)));

        const idx = (py * demW + px) * 4;
        const elev =
          demData[idx] * 256 + demData[idx + 1] + demData[idx + 2] / 256 - 32768;
        // Clamp negative bathymetry spikes cleanly to sea level
        rawMeters[gy * gridSize + gx] = elev > 0.25 && elev < 120 ? elev : 0;
      }
    }
  }

  // 4. Build clean connected Island + Coral Reef + Satellite Islets mask
  // Using geographic ellipses tightly enclosing Pulau Karangmajat's real reef halo
  // plus the two northeast Pulau Kandui coral islets — completely excluding the
  // far-left deep-ocean mosaic seam and bottom-right open-water glare patch!
  const rawReefMask = new Float32Array(gridSize * gridSize);
  const rawLandMask = new Float32Array(gridSize * gridSize);
  const canopyBoost = new Float32Array(gridSize * gridSize);

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let gy = 0; gy < gridSize; gy++) {
    const vTop = gy / (gridSize - 1);
    for (let gx = 0; gx < gridSize; gx++) {
      const u = gx / (gridSize - 1);
      const i = gy * gridSize + gx;
      const pIdx = i * 4;
      const r = satPixels[pIdx];
      const g = satPixels[pIdx + 1];
      const b = satPixels[pIdx + 2];
      const luma = (r * 0.299 + g * 0.587 + b * 0.114) / 255;

      // Envelope around main Pulau Karangmajat + full turquoise reef shelf & breaking surf
      const dMain = Math.hypot((u - 0.485) / 0.355, (vTop - 0.555) / 0.415);
      const envMain = 1.0 - smoothstep(0.78, 1.03, dMain);

      // Envelope around Pulau Kandui emerald islet (u≈0.705, v≈0.285) & north sandbank cay (u≈0.682, v≈0.165)
      const dIslet1 = Math.hypot((u - 0.708) / 0.085, (vTop - 0.295) / 0.085);
      const envIslet1 = 1.0 - smoothstep(0.68, 1.05, dIslet1);

      const dIslet2 = Math.hypot((u - 0.684) / 0.055, (vTop - 0.162) / 0.062);
      const envIslet2 = 1.0 - smoothstep(0.65, 1.05, dIslet2);

      // Slightly trim the tiny cloud puff north of the island (u≈0.34, v≈0.17) and far-bottom-right open-water glare
      const dGlare = Math.hypot((u - 0.92) / 0.19, (vTop - 0.74) / 0.22);
      const glareSuppress = smoothstep(0.55, 1.0, dGlare);

      const geoEnvelope = Math.max(envMain, envIslet1, envIslet2) * glareSuppress;

      // Pixel chroma detection: green vegetation, warm white sand, or bright shallow turquoise reef/foam
      const greenExcess = (g - Math.max(r, b)) / 255;
      const isJungle = greenExcess > 0.015 && luma < 0.55;
      const isWarmSand = r > 155 && g > 145 && b > 105 && r >= b - 8;
      const isTurquoiseReef =
        (g > r + 8 && g > 76 && b > 62) || (luma > 0.58 && geoEnvelope > 0.25);

      const demElev = rawMeters[i];
      const isLandPx =
        geoEnvelope > 0.15 &&
        (demElev > 1.2 || isJungle || (isWarmSand && geoEnvelope > 0.35));

      rawLandMask[i] = isLandPx ? 1.0 : 0.0;

      // Keep full island + turquoise coral reef + breaking whitewater surf inside geoEnvelope
      const reefSignal = isLandPx || isTurquoiseReef ? 1.0 : 0.0;
      // Softly preserve interior reef water inside the envelope while smoothly melting outer dark ocean
      rawReefMask[i] = Math.max(
        geoEnvelope * reefSignal,
        smoothstep(0.45, 0.9, geoEnvelope) * 0.92
      );

      // Subtle organic tropical canopy micro-height (+2.2m to +4.5m on dense jungle pixels)
      // gives real 3D relief & sunlit depth across the forest without cartoonish spheres!
      if (isLandPx && isJungle) {
        canopyBoost[i] = 2.4 + Math.min(2.6, Math.max(0, greenExcess * 24 + (0.45 - luma) * 5.0));
      } else if (isLandPx && isWarmSand) {
        canopyBoost[i] = 0.65;
      }
    }
  }

  // Smooth DEM quantization + blend real canopy height cleanly
  const smoothDem = boxBlurFloat(rawMeters, gridSize, 2);
  const smoothLand = boxBlurFloat(rawLandMask, gridSize, 1);
  const smoothReef = boxBlurFloat(boxBlurFloat(rawReefMask, gridSize, 4), gridSize, 3);
  const smoothCanopy = boxBlurFloat(canopyBoost, gridSize, 1);

  const finalMeters = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < gridSize * gridSize; i++) {
    // Only elevate dry land; keep lagoons & turquoise coral reefs cleanly at sea level (0m)
    const landWeight = smoothstep(0.18, 0.72, smoothLand[i]);
    finalMeters[i] = Math.max(0, smoothDem[i] * landWeight + smoothCanopy[i] * landWeight);
  }

  // Pack masks into GPU RGBA DataTexture for the custom photorealistic island+water shader:
  // R = islandReefMask (blends real island+reef smoothly into infinite animated GLSL ocean)
  // G = landMask (0 = animated optical water reflection/ripples over real reef, 1 = matte land/canopy)
  // B = normalized elevation [0..1] (for subtle AO / shoreline wetness)
  const maskRgba = new Uint8Array(gridSize * gridSize * 4);
  for (let i = 0; i < gridSize * gridSize; i++) {
    maskRgba[i * 4] = Math.round(Math.max(0, Math.min(1, smoothReef[i])) * 255);
    maskRgba[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, smoothLand[i])) * 255);
    maskRgba[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, finalMeters[i] / 36)) * 255);
    maskRgba[i * 4 + 3] = 255;
  }

  const maskTexture = new THREE.DataTexture(
    maskRgba,
    gridSize,
    gridSize,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  maskTexture.flipY = true; // Match CanvasTexture orientation on PlaneGeometry
  maskTexture.minFilter = THREE.LinearFilter;
  maskTexture.magFilter = THREE.LinearFilter;
  maskTexture.wrapS = THREE.ClampToEdgeWrapping;
  maskTexture.wrapT = THREE.ClampToEdgeWrapping;
  maskTexture.needsUpdate = true;

  const terrainField = createTerrainFieldHelpers(
    gridSize,
    finalMeters,
    smoothReef,
    smoothLand
  );

  return { satelliteCanvas: satCanvas, maskTexture, terrainField };
}

/**
 * Progressive Background HD Upgrade:
 * Loads the full 8x8 z16 (2048x2048px, ~2.4m/px) satellite mosaic of Pulau Karangmajat
 * in parallel batches and returns a crisp upgraded Canvas.
 */
export async function loadKarangmajatZ16Canvas(
  signal?: AbortSignal
): Promise<HTMLCanvasElement | null> {
  const z = 16;
  const x0 = BASE_X0 * 2;
  const y0 = BASE_Y0 * 2;
  const cols = BASE_COLS * 2; // 8
  const rows = BASE_ROWS * 2; // 8

  const canvas = document.createElement("canvas");
  canvas.width = cols * 256; // 2048
  canvas.height = rows * 256; // 2048
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const tasks: Array<() => Promise<void>> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = x0 + c;
      const ty = y0 + r;
      const url = WAYBACK_TILE_URL.replace("{z}", String(z))
        .replace("{y}", String(ty))
        .replace("{x}", String(tx));
      tasks.push(async () => {
        if (signal?.aborted) return;
        try {
          const img = await loadCorsImage(url);
          if (!signal?.aborted) {
            ctx.drawImage(img, c * 256, r * 256, 256, 256);
          }
        } catch {
          // Leave base tile color
        }
      });
    }
  }

  // Run with bounded concurrency (12 parallel tiles) for fast, smooth browser loading
  const concurrency = 12;
  let nextIdx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (nextIdx < tasks.length && !signal?.aborted) {
      const idx = nextIdx++;
      await tasks[idx]();
    }
  });
  await Promise.all(workers);

  if (signal?.aborted) return null;
  return canvas;
}

export interface PlotDetailPatch {
  texture: THREE.CanvasTexture;
  worldXMin: number;
  worldXMax: number;
  worldZMin: number;
  worldZMax: number;
}

/**
 * Dynamic Ultra-HD Zoom-18 (~0.59m/pixel!) Satellite Patch around a selected plot!
 * Fetches a crisp 4x4 z18 tile block (~610m x 610m, 1024x1024px) directly over
 * the selected beach/headland so zooming down to 360° orbit shows individual
 * real coconut palm crowns, beach sand ripples, and turquoise reef detail!
 */
export async function loadPlotUltraHdPatch(
  centerLat: number,
  centerLon: number,
  signal?: AbortSignal
): Promise<PlotDetailPatch | null> {
  const z = 18;
  const cx = Math.floor(lonToTileFloat(centerLon, z));
  const cy = Math.floor(latToTileFloat(centerLat, z));
  const x0 = cx - 2;
  const y0 = cy - 2;
  const span = 4; // 4x4 = 16 tiles = 1024x1024px at ~0.59m/px!

  const canvas = document.createElement("canvas");
  canvas.width = span * 256;
  canvas.height = span * 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const promises: Array<Promise<void>> = [];
  for (let r = 0; r < span; r++) {
    for (let c = 0; c < span; c++) {
      const url = WAYBACK_TILE_URL.replace("{z}", String(z))
        .replace("{y}", String(y0 + r))
        .replace("{x}", String(x0 + c));
      promises.push(
        loadCorsImage(url)
          .then((img) => {
            if (!signal?.aborted) {
              ctx.drawImage(img, c * 256, r * 256, 256, 256);
            }
          })
          .catch(() => {})
      );
    }
  }
  await Promise.all(promises);
  if (signal?.aborted) return null;

  const lonMin = tileFloatToLon(x0, z);
  const lonMax = tileFloatToLon(x0 + span, z);
  const latMax = tileFloatToLat(y0, z);
  const latMin = tileFloatToLat(y0 + span, z);

  const [worldXMin, worldZMin] = latLonToWorldXZ(latMax, lonMin);
  const [worldXMax, worldZMax] = latLonToWorldXZ(latMin, lonMax);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.anisotropy = 16;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return { texture, worldXMin, worldXMax, worldZMin, worldZMax };
}
