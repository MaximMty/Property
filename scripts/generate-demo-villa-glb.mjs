/**
 * Generates a real, standards-compliant GLB (Binary glTF 2.0) 3D architectural model
 * of "Villa Serenity – Bali" with cleanly named room meshes that map 1-to-1
 * to the database rooms:
 *   Living_Room, Master_Bedroom, Bedroom_2, Bedroom_3, Kitchen,
 *   Bathroom_1, Bathroom_2, Swimming_Pool, Garden
 * plus non-room architectural shell elements (Base_Plinth, Roof_Canopy).
 *
 * Run with: npm run generate:demo-glb
 */
import fs from "node:fs";
import path from "node:path";

function createBoxGeometry(w, h, d, cx, cy, cz) {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;

  const positions = [
    // +Z front
    cx - hw, cy - hh, cz + hd,  cx + hw, cy - hh, cz + hd,  cx + hw, cy + hh, cz + hd,  cx - hw, cy + hh, cz + hd,
    // -Z back
    cx + hw, cy - hh, cz - hd,  cx - hw, cy - hh, cz - hd,  cx - hw, cy + hh, cz - hd,  cx + hw, cy + hh, cz - hd,
    // +Y top
    cx - hw, cy + hh, cz + hd,  cx + hw, cy + hh, cz + hd,  cx + hw, cy + hh, cz - hd,  cx - hw, cy + hh, cz - hd,
    // -Y bottom
    cx - hw, cy - hh, cz - hd,  cx + hw, cy - hh, cz - hd,  cx + hw, cy - hh, cz + hd,  cx - hw, cy - hh, cz + hd,
    // +X right
    cx + hw, cy - hh, cz + hd,  cx + hw, cy - hh, cz - hd,  cx + hw, cy + hh, cz - hd,  cx + hw, cy + hh, cz + hd,
    // -X left
    cx - hw, cy - hh, cz - hd,  cx - hw, cy - hh, cz + hd,  cx - hw, cy + hh, cz + hd,  cx - hw, cy + hh, cz - hd,
  ];

  const normals = [
    0,0,1, 0,0,1, 0,0,1, 0,0,1,
    0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
    0,1,0, 0,1,0, 0,1,0, 0,1,0,
    0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0,
    1,0,0, 1,0,0, 1,0,0, 1,0,0,
    -1,0,0, -1,0,0, -1,0,0, -1,0,0,
  ];

  const indices = [];
  for (let f = 0; f < 6; f++) {
    const o = f * 4;
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]);
    minY = Math.min(minY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]);
    maxX = Math.max(maxX, positions[i]);
    maxY = Math.max(maxY, positions[i + 1]);
    maxZ = Math.max(maxZ, positions[i + 2]);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  };
}

const roomDefinitions = [
  // Ground plinth & architectural canopy (unmapped architectural context)
  { name: "Base_Plinth", w: 22, h: 0.35, d: 18, x: 0, y: -0.175, z: 0, color: [0.89, 0.88, 0.85, 1.0] },
  { name: "Roof_Canopy", w: 13.5, h: 0.28, d: 7.5, x: -1.5, y: 6.35, z: -2.2, color: [0.22, 0.24, 0.27, 1.0] },

  // Mapped interactive rooms
  { name: "Living_Room", w: 7.4, h: 3.1, d: 5.4, x: -2.0, y: 1.55, z: -0.6, color: [0.95, 0.94, 0.91, 1.0] },
  { name: "Kitchen", w: 4.4, h: 3.0, d: 4.8, x: 4.0, y: 1.5, z: -0.9, color: [0.92, 0.91, 0.89, 1.0] },
  { name: "Bedroom_3", w: 4.6, h: 2.9, d: 4.4, x: -8.1, y: 1.45, z: -1.2, color: [0.93, 0.92, 0.90, 1.0] },
  { name: "Bathroom_2", w: 3.0, h: 2.9, d: 3.2, x: -8.1, y: 1.45, z: 2.7, color: [0.88, 0.90, 0.92, 1.0] },

  // Upper floor suites
  { name: "Master_Bedroom", w: 6.8, h: 2.95, d: 5.2, x: -2.2, y: 4.62, z: -2.0, color: [0.96, 0.95, 0.93, 1.0] },
  { name: "Bathroom_1", w: 3.4, h: 2.95, d: 3.8, x: -7.4, y: 4.62, z: -2.0, color: [0.87, 0.90, 0.92, 1.0] },
  { name: "Bedroom_2", w: 4.8, h: 2.95, d: 4.6, x: 3.7, y: 4.62, z: -2.0, color: [0.94, 0.93, 0.90, 1.0] },

  // Exterior pool & garden
  { name: "Swimming_Pool", w: 10.6, h: 0.45, d: 4.0, x: -0.6, y: 0.225, z: 4.6, color: [0.16, 0.64, 0.72, 1.0] },
  { name: "Garden", w: 5.4, h: 0.25, d: 7.4, x: 7.8, y: 0.125, z: 3.2, color: [0.42, 0.65, 0.46, 1.0] },
];

function pad4(buf) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem)]);
}

function buildGlb() {
  const binaryChunks = [];
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const meshes = [];
  const nodes = [];
  let byteOffset = 0;

  for (let i = 0; i < roomDefinitions.length; i++) {
    const def = roomDefinitions[i];
    const geom = createBoxGeometry(def.w, def.h, def.d, def.x, def.y, def.z);

    const posBuf = pad4(Buffer.from(geom.positions.buffer));
    const normBuf = pad4(Buffer.from(geom.normals.buffer));
    const idxBuf = pad4(Buffer.from(geom.indices.buffer));

    const posViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: geom.positions.byteLength, target: 34962 });
    binaryChunks.push(posBuf);
    byteOffset += posBuf.length;

    const normViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: geom.normals.byteLength, target: 34962 });
    binaryChunks.push(normBuf);
    byteOffset += normBuf.length;

    const idxViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: geom.indices.byteLength, target: 34963 });
    binaryChunks.push(idxBuf);
    byteOffset += idxBuf.length;

    const posAccIdx = accessors.length;
    accessors.push({
      bufferView: posViewIdx,
      componentType: 5126,
      count: geom.positions.length / 3,
      type: "VEC3",
      min: geom.min,
      max: geom.max,
    });

    const normAccIdx = accessors.length;
    accessors.push({
      bufferView: normViewIdx,
      componentType: 5126,
      count: geom.normals.length / 3,
      type: "VEC3",
    });

    const idxAccIdx = accessors.length;
    accessors.push({
      bufferView: idxViewIdx,
      componentType: 5123,
      count: geom.indices.length,
      type: "SCALAR",
    });

    const matIdx = materials.length;
    materials.push({
      name: `${def.name}_Mat`,
      pbrMetallicRoughness: {
        baseColorFactor: def.color,
        metallicFactor: 0.05,
        roughnessFactor: 0.72,
      },
    });

    const meshIdx = meshes.length;
    meshes.push({
      name: def.name,
      primitives: [
        {
          attributes: { POSITION: posAccIdx, NORMAL: normAccIdx },
          indices: idxAccIdx,
          material: matIdx,
        },
      ],
    });

    nodes.push({ name: def.name, mesh: meshIdx });
  }

  const binBuffer = Buffer.concat(binaryChunks);
  const gltf = {
    asset: { version: "2.0", generator: "BuildView Demo Villa Generator" },
    scene: 0,
    scenes: [{ name: "Villa_Serenity_Bali", nodes: nodes.map((_, idx) => idx) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.length }],
  };

  let jsonStr = JSON.stringify(gltf);
  while (Buffer.byteLength(jsonStr, "utf8") % 4 !== 0) {
    jsonStr += " ";
  }
  const jsonBuffer = Buffer.from(jsonStr, "utf8");

  const totalLength = 12 + 8 + jsonBuffer.length + 8 + binBuffer.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonChunkHeader = Buffer.alloc(8);
  jsonChunkHeader.writeUInt32LE(jsonBuffer.length, 0);
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binChunkHeader = Buffer.alloc(8);
  binChunkHeader.writeUInt32LE(binBuffer.length, 0);
  binChunkHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  return Buffer.concat([header, jsonChunkHeader, jsonBuffer, binChunkHeader, binBuffer]);
}

const outDir = path.join(process.cwd(), "public", "demo");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "villa-serenity.glb");
const glb = buildGlb();
fs.writeFileSync(outPath, glb);
console.log(`Generated ${outPath} (${glb.length} bytes, ${roomDefinitions.length} meshes)`);
