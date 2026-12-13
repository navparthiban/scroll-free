// Draws the home screen icon (a sun over a calm horizon) as PNG files.
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const DUSK = [0x1f, 0x2b, 0x33];
const SAGE = [0xa9, 0xcb, 0xb7];

// x and y run from 0 to 1.
const isSage = (x, y) =>
  (Math.hypot(x - 0.5, y - 0.58) < 0.24 && y < 0.58)
  || (Math.abs(y - 0.66) < 0.022 && Math.abs(x - 0.5) < 0.32);

function chunk(type, body) {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'ascii');
  body.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
}

function png(size) {
  const rows = Buffer.alloc(size * (size * 3 + 1));
  const n = 4; // samples per pixel side, for smooth edges
  let i = 0;
  for (let py = 0; py < size; py++) {
    rows[i++] = 0;
    for (let px = 0; px < size; px++) {
      let hits = 0;
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) {
          if (isSage((px + (a + 0.5) / n) / size, (py + (b + 0.5) / n) / size)) hits++;
        }
      }
      for (let c = 0; c < 3; c++) rows[i++] = Math.round(DUSK[c] + (SAGE[c] - DUSK[c]) * (hits / (n * n)));
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [180, 512]) writeFileSync(new URL(`../icon-${size}.png`, import.meta.url), png(size));
