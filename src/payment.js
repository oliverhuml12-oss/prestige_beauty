// České číslo účtu → IBAN, text QR platby (standard SPAYD) a PNG s QR kódem.
import qrcode from './vendor/qrcode-generator.mjs';

const WEIGHTS = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1];
const mod11 = (digits) =>
  [...digits.padStart(10, '0')].reduce((sum, d, i) => sum + Number(d) * WEIGHTS[i], 0) % 11 === 0;

// Vrátí { account, iban }, nebo null, když číslo účtu chybí nebo nemá platný kontrolní součet (překlep).
export function parseAccount(input) {
  const account = String(input || '').replace(/\s/g, '');
  const m = account.match(/^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/);
  if (!m) return null;
  const [, prefix = '', number, bank] = m;
  if (!Number(number) || !mod11(prefix) || !mod11(number)) return null;
  const bban = bank + prefix.padStart(6, '0') + number.padStart(10, '0');
  const check = 98n - (BigInt(bban + '123500') % 97n); // CZ = 12 35
  return { account, iban: 'CZ' + String(check).padStart(2, '0') + bban };
}

export function spayd({ iban, amount, vs }) {
  return `SPD*1.0*ACC:${iban}*AM:${amount.toFixed(2)}*CC:CZK*X-VS:${vs}*MSG:POUKAZ ${vs}`;
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function chunk(type, data) {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) crc = CRC[(crc ^ out[i]) & 255] ^ (crc >>> 8);
  view.setUint32(data.length + 8, (crc ^ 0xffffffff) >>> 0);
  return out;
}

export async function qrPng(text, scale = 8) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const margin = 4;
  const count = qr.getModuleCount();
  const size = (count + 2 * margin) * scale;
  // Odstíny šedi, 8 bitů: každý řádek začíná bajtem filtru (0).
  const raw = new Uint8Array((size + 1) * size).fill(255);
  for (let y = 0; y < size; y++) {
    raw[y * (size + 1)] = 0;
    const row = Math.floor(y / scale) - margin;
    if (row < 0 || row >= count) continue;
    for (let x = 0; x < size; x++) {
      const col = Math.floor(x / scale) - margin;
      if (col >= 0 && col < count && qr.isDark(row, col)) raw[y * (size + 1) + 1 + x] = 0;
    }
  }
  const idat = new Uint8Array(await new Response(
    new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  ihdr[8] = 8;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array())];
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
