import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "../client/public");
fs.mkdirSync(outDir, { recursive: true });

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderCricketIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const ballR = size * 0.34;
  const cornerR = size * 0.22;

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x += 1) {
      const idx = rowStart + 1 + x * 4;
      // Rounded square mask
      const rx = Math.max(0, Math.abs(x - cx) - (cx - cornerR));
      const ry = Math.max(0, Math.abs(y - cy) - (cy - cornerR));
      const outside = Math.hypot(rx, ry) > cornerR;

      if (outside) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Dark stadium background
      let r = 9;
      let g = 14;
      let b = 26;

      // Subtle emerald glow top-left
      const glow = Math.max(0, 1 - Math.hypot(x - size * 0.25, y - size * 0.2) / (size * 0.7));
      r = Math.round(r + glow * 8);
      g = Math.round(g + glow * 32);
      b = Math.round(b + glow * 26);

      // Cricket ball
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= ballR) {
        const nx = dx / ballR;
        const ny = dy / ballR;
        const light = Math.max(0, Math.min(1, 0.72 - nx * 0.42 - ny * 0.48));
        r = Math.round(150 + light * 100);
        g = Math.round(28 + light * 90);
        b = Math.round(24 + light * 30);

        // Diagonal dashed cricket seam
        const seamDist = Math.abs(nx - ny);
        const stitchPhase = ((nx + ny + 1) * 14) % 1;
        if (Math.abs(seamDist - 0.08) < 0.035 && stitchPhase < 0.55) {
          r = 255;
          g = 247;
          b = 235;
        }
        if (Math.abs(seamDist + 0.08) < 0.035 && stitchPhase < 0.55) {
          r = 255;
          g = 247;
          b = 235;
        }
      }

      // Live green dot top-right
      const dotDist = Math.hypot(x - size * 0.78, y - size * 0.22);
      if (dotDist < size * 0.085) {
        r = 16;
        g = 185;
        b = 129;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(outDir, "icon-192.png"), renderCricketIcon(192));
fs.writeFileSync(path.join(outDir, "icon-512.png"), renderCricketIcon(512));
console.log("Generated icon-192.png and icon-512.png");
