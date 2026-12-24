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

function renderMonochromeIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const ballR = size * 0.3;
  const cornerR = size * 0.2;

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const idx = rowStart + 1 + x * 4;
      const rx = Math.max(0, Math.abs(x - cx) - (cx - cornerR));
      const ry = Math.max(0, Math.abs(y - cy) - (cy - cornerR));
      const cornerDist = Math.hypot(rx, ry);

      if (cornerDist > cornerR) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Matte black background #0a0a0a with crisp hairline border #262626
      let r = 10;
      let g = 10;
      let b = 10;

      const edge =
        x < 2 || x >= size - 2 || y < 2 || y >= size - 2 || cornerDist > cornerR - 2;
      if (edge) {
        r = 38;
        g = 38;
        b = 38;
      }

      // Solid white ball with dashed monochrome seam
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= ballR) {
        r = 250;
        g = 250;
        b = 250;
        const nx = dx / ballR;
        const ny = dy / ballR;
        const seamDist = Math.abs(nx - ny);
        const stitchPhase = ((nx + ny + 1) * 10) % 1;
        if (seamDist < 0.05 && stitchPhase < 0.58) {
          r = 10;
          g = 10;
          b = 10;
        }
      }

      // Minimal broadcast red live indicator dot
      const dotDist = Math.hypot(x - size * 0.77, y - size * 0.23);
      if (dotDist < size * 0.07) {
        r = 220;
        g = 38;
        b = 38;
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
  ihdr[8] = 8;
  ihdr[9] = 6;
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

fs.writeFileSync(path.join(outDir, "icon-192.png"), renderMonochromeIcon(192));
fs.writeFileSync(path.join(outDir, "icon-512.png"), renderMonochromeIcon(512));
console.log("Regenerated minimal monochrome icons");
