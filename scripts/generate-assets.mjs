import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');

const SAMPLE_RATE = 48000;
const CHANNELS = 1;
const BIT_DEPTH = 16;

// Deterministic PRNG for reproducible starter assets
function createRng(seed = 1337) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function writeWavFile(relPath, samples) {
  const fullPath = path.join(ASSETS_DIR, relPath);
  ensureDir(path.dirname(fullPath));

  const numSamples = samples.length;
  const blockAlign = (CHANNELS * BIT_DEPTH) / 8;
  const byteRate = SAMPLE_RATE * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  // RIFF header
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);

  // fmt chunk
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(CHANNELS, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(BIT_DEPTH, 34);

  // data chunk
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const s = clamp(samples[i], -1, 1);
    const int16 = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    buf.writeInt16LE(int16, 44 + i * 2);
  }

  try {
    fs.writeFileSync(fullPath, buf);
  } catch (err) {
    if (err && (err.code === 'EBUSY' || err.code === 'EPERM') && fs.existsSync(fullPath)) {
      const existingSize = fs.statSync(fullPath).size;
      return {
        path: `assets/${relPath.replace(/\\/g, '/')}`,
        bytes: existingSize,
        sampleRate: SAMPLE_RATE,
        channels: CHANNELS,
        bitDepth: BIT_DEPTH,
        durationSec: Number((numSamples / SAMPLE_RATE).toFixed(3)),
        skippedLocked: true,
      };
    }
    throw err;
  }
  return {
    path: `assets/${relPath.replace(/\\/g, '/')}`,
    bytes: buf.length,
    sampleRate: SAMPLE_RATE,
    channels: CHANNELS,
    bitDepth: BIT_DEPTH,
    durationSec: Number((numSamples / SAMPLE_RATE).toFixed(3)),
  };
}

// Simple state-variable bandpass filter for noise sweeps
function synthWhoosh({ durationSec, peakFreqStart, peakFreqEnd, peakPos, q, seed, gain }) {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(seed);

  let low = 0;
  let band = 0;

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const noise = rng() * 2 - 1;

    // Exponential frequency sweep up then slightly down
    const sweepCurve = Math.sin(Math.PI * Math.pow(t, 0.85));
    const fc = peakFreqStart + (peakFreqEnd - peakFreqStart) * sweepCurve;
    const f = 2 * Math.sin((Math.PI * clamp(fc, 80, SAMPLE_RATE * 0.4)) / SAMPLE_RATE);

    low += f * band;
    const high = noise - low - q * band;
    band += f * high;

    // Smooth asymmetric bell envelope peaking around peakPos
    let env;
    if (t < peakPos) {
      env = Math.pow(t / peakPos, 2.2);
    } else {
      env = Math.pow((1 - t) / (1 - peakPos), 2.0);
    }
    env = clamp(env, 0, 1);

    // Light saturation for body
    out[i] = Math.tanh(band * gain * env * 2.4) * 0.92;
  }

  return out;
}

function synthClick() {
  const durationSec = 0.045;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(404);

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 170);
    const snap = Math.sin(2 * Math.PI * (2400 - t * 22000) * t);
    const body = Math.sin(2 * Math.PI * 1150 * t) * Math.exp(-t * 95);
    const tick = (rng() * 2 - 1) * Math.exp(-t * 420);
    out[i] = (snap * 0.55 + body * 0.3 + tick * 0.25) * env * 0.88;
  }
  return out;
}

function synthPop() {
  const durationSec = 0.14;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);

  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    // Fast upward blip into downward bubble pitch drop
    const freq = t < 0.015 ? 420 + (t / 0.015) * 480 : 900 * Math.exp(-(t - 0.015) * 28) + 120;
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const attack = clamp(t / 0.004, 0, 1);
    const decay = Math.exp(-t * 28);
    out[i] = Math.sin(phase) * attack * decay * 0.9;
  }
  return out;
}

function synthRiser() {
  const durationSec = 1.5;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(909);

  let phase1 = 0;
  let phase2 = 0;
  let low = 0;
  let band = 0;

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const env = Math.pow(t, 2.1) * clamp((1 - t) / 0.025, 0, 1);

    // Ascending harmonic tone
    const f1 = 110 * Math.pow(12, t);
    const f2 = f1 * 1.498; // fifth
    phase1 += (2 * Math.PI * f1) / SAMPLE_RATE;
    phase2 += (2 * Math.PI * f2) / SAMPLE_RATE;
    const tone = Math.sin(phase1) * 0.36 + Math.sin(phase2) * 0.18;

    // Ascending filtered air noise
    const noise = rng() * 2 - 1;
    const fc = 260 * Math.pow(20, t);
    const ff = 2 * Math.sin((Math.PI * clamp(fc, 120, SAMPLE_RATE * 0.4)) / SAMPLE_RATE);
    low += ff * band;
    const high = noise - low - 0.32 * band;
    band += ff * high;

    out[i] = Math.tanh((tone + band * 0.55) * env * 1.4) * 0.9;
  }
  return out;
}

function synthImpactSub() {
  const durationSec = 0.95;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(707);

  let phase = 0;
  let lowNoise = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    // Sub frequency drop from 165Hz to 38Hz
    const freq = 38 + 127 * Math.exp(-t * 14);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const subEnv = clamp(t / 0.005, 0, 1) * Math.exp(-t * 3.8);
    const sub = Math.sin(phase) * subEnv * 0.95;

    // Punchy low-mid transient thump
    const noise = rng() * 2 - 1;
    lowNoise = lowNoise * 0.85 + noise * 0.15;
    const punch = lowNoise * Math.exp(-t * 42) * 1.3;

    out[i] = Math.tanh((sub + punch) * 1.35) * 0.94;
  }
  return out;
}

function synthShutter() {
  const durationSec = 0.18;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(303);

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const noise = rng() * 2 - 1;
    // Double mechanical blade click (t=0 and t=0.055)
    const c1 = Math.exp(-t * 190) * (noise * 0.7 + Math.sin(2 * Math.PI * 1900 * t) * 0.3);
    const t2 = t - 0.055;
    const c2 = t2 > 0 ? Math.exp(-t2 * 160) * (noise * 0.8 + Math.sin(2 * Math.PI * 1250 * t2) * 0.2) : 0;
    out[i] = clamp((c1 + c2 * 0.85) * 0.9, -1, 1);
  }
  return out;
}

function synthGlitch() {
  const durationSec = 0.32;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(606);

  let holdVal = 0;
  let holdCounter = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const gate = Math.sin(2 * Math.PI * 29 * t) > -0.15 ? 1 : 0;
    if (holdCounter <= 0) {
      holdVal = (rng() * 2 - 1) * 0.85;
      holdCounter = Math.floor(6 + rng() * 36);
    }
    holdCounter--;
    const buzz = Math.sin(2 * Math.PI * (340 + Math.floor(t * 24) * 95) * t) > 0 ? 0.25 : -0.25;
    const env = clamp(1 - t / durationSec, 0, 1);
    out[i] = clamp((holdVal * 0.7 + buzz) * gate * env, -1, 1);
  }
  return out;
}

function synthBeep() {
  const durationSec = 0.26;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = clamp(t / 0.008, 0, 1) * clamp((durationSec - t) / 0.02, 0, 1);
    const tone = Math.sin(2 * Math.PI * 960 * t) * 0.65 + Math.sin(2 * Math.PI * 1920 * t) * 0.15;
    out[i] = tone * env * 0.85;
  }
  return out;
}

function synthStamp() {
  const durationSec = 0.35;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(505);

  let phase = 0;
  let low = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 58 + 145 * Math.exp(-t * 36);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const thud = Math.sin(phase) * Math.exp(-t * 18) * 0.9;
    const nse = rng() * 2 - 1;
    low = low * 0.72 + nse * 0.28;
    const slap = low * Math.exp(-t * 55) * 1.1;
    out[i] = Math.tanh((thud + slap) * 1.3) * 0.92;
  }
  return out;
}

function synthTick() {
  const durationSec = 0.06;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(808);

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 210);
    const click = Math.sin(2 * Math.PI * 2200 * t) * 0.6 + (rng() * 2 - 1) * 0.4;
    out[i] = clamp(click * env * 0.85, -1, 1);
  }
  return out;
}

function synthCardFlipSoft() {
  const durationSec = 0.24;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(1212);

  let low = 0;
  let band = 0;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const noise = rng() * 2 - 1;
    // Crisp paper flick sweeping up then settling softly
    const fc = 950 + 2600 * Math.sin(Math.PI * Math.pow(t, 0.7));
    const f = 2 * Math.sin((Math.PI * clamp(fc, 200, SAMPLE_RATE * 0.4)) / SAMPLE_RATE);
    low += f * band;
    const high = noise - low - 0.42 * band;
    band += f * high;

    const env = Math.pow(clamp(t / 0.14, 0, 1), 1.4) * Math.exp(-Math.max(0, t - 0.14) * 5.2);
    const snap = Math.exp(-Math.pow((t - 0.22) * 18, 2)) * 0.45;
    out[i] = clamp((band * 1.4 + snap * noise) * env * 0.9, -1, 1);
  }
  return out;
}

function synthMarkerSwipe() {
  const durationSec = 0.34;
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  const rng = createRng(3434);

  let low = 0;
  let band = 0;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const noise = rng() * 2 - 1;
    // Filtered dry felt-tip marker across textured paper
    const fc = 1800 + 1100 * t;
    const f = 2 * Math.sin((Math.PI * clamp(fc, 300, SAMPLE_RATE * 0.4)) / SAMPLE_RATE);
    low += f * band;
    const high = noise - low - 0.26 * band;
    band += f * high;

    const attack = clamp(t / 0.08, 0, 1);
    const release = clamp((1 - t) / 0.18, 0, 1);
    const texture = 0.78 + 0.22 * Math.sin(t * Math.PI * 16);
    out[i] = clamp(band * attack * release * texture * 1.1, -1, 1);
  }
  return out;
}

function generateAliCreamBgPng() {
  const width = 1920;
  const height = 1080;
  const pixels = Buffer.alloc(width * height * 4);
  const rng = createRng(2027);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      // Subtle organic layered cream wave (#FAF8F5 -> #EFEAE4)
      const wave1 = 0.68 + 0.08 * Math.sin(u * 5.2 + 0.6) + 0.04 * Math.cos(u * 9.5);
      const wave2 = 0.22 + 0.06 * Math.cos(u * 4.4 - 0.4);
      const grain = (rng() - 0.5) * 4;

      let r = 250;
      let g = 248;
      let b = 245;
      if (v > wave1 || v < wave2 * 0.65) {
        r = 239;
        g = 234;
        b = 228;
      } else if (Math.abs(u - 0.86) < 0.18 && Math.abs(v - 0.25) < 0.22) {
        const d = Math.hypot((u - 0.86) / 0.18, (v - 0.25) / 0.22);
        if (d < 1) {
          const blend = (1 - d) * 0.32;
          r = Math.round(r * (1 - blend) + 251 * blend);
          g = Math.round(g * (1 - blend) + 230 * blend);
          b = Math.round(b * (1 - blend) + 212 * blend);
        }
      }

      const idx = (y * width + x) * 4;
      pixels[idx] = clamp(Math.round(r + grain), 0, 255);
      pixels[idx + 1] = clamp(Math.round(g + grain), 0, 255);
      pixels[idx + 2] = clamp(Math.round(b + grain), 0, 255);
      pixels[idx + 3] = 255;
    }
  }

  return writePngFile('templates/overlays/ali_cream_bg.png', width, height, pixels);
}

// --- Pure Node PNG encoder (RGB / RGBA, 8-bit) ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function writePngFile(relPath, width, height, rgbaPixels) {
  const fullPath = path.join(ASSETS_DIR, relPath);
  ensureDir(path.dirname(fullPath));

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgbaPixels.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw, { level: 6 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.writeFileSync(fullPath, png);
  return {
    path: `assets/${relPath.replace(/\\/g, '/')}`,
    bytes: png.length,
    width,
    height,
  };
}

function generatePaperTexturePng() {
  const width = 1920;
  const height = 1080;
  const pixels = Buffer.alloc(width * height * 4);
  const rng = createRng(2026);

  // Subtle low-frequency warm/dark paper fibers + fine grain
  for (let y = 0; y < height; y++) {
    const ny = y / height - 0.5;
    const bandWave = Math.sin(y * 0.045) * 4 + Math.cos(y * 0.13) * 2;
    for (let x = 0; x < width; x++) {
      const nx = x / width - 0.5;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const vignette = clamp(1 - dist * 0.55, 0.55, 1);

      const fiber = Math.sin(x * 0.017 + y * 0.011) * 5;
      const grain = (rng() - 0.5) * 26;
      const base = (36 + fiber + bandWave + grain) * vignette;

      // Subtle warm editorial tint
      const r = clamp(Math.round(base + 12), 0, 255);
      const g = clamp(Math.round(base + 7), 0, 255);
      const b = clamp(Math.round(base - 2), 0, 255);
      const idx = (y * width + x) * 4;
      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = 255;
    }
  }

  return writePngFile('templates/overlays/paper_texture.png', width, height, pixels);
}

function generateFilmBurnLeakPng() {
  const width = 1920;
  const height = 1080;
  const pixels = Buffer.alloc(width * height * 4);
  const rng = createRng(8080);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;

      // Two warm amber/orange edge leaks + subtle top corner flare
      const d1 = Math.hypot((u - 0.02) * 1.1, (v - 0.52) * 0.72);
      const d2 = Math.hypot((u - 0.99) * 1.25, (v - 0.22) * 0.85);
      const d3 = Math.hypot((u - 0.18) * 1.5, (v - 0.08) * 1.3);

      const streak = 0.86 + 0.14 * Math.sin(v * 24 + u * 6);
      const grain = (rng() - 0.5) * 0.04;

      const leak1 = Math.exp(-d1 * d1 * 6.5) * 1.05 * streak;
      const leak2 = Math.exp(-d2 * d2 * 8.5) * 0.72;
      const leak3 = Math.exp(-d3 * d3 * 12.0) * 0.48;
      const intensity = clamp(leak1 + leak2 + leak3 + grain, 0, 1);

      const r = clamp(Math.round(255 * Math.pow(intensity, 0.72)), 0, 255);
      const g = clamp(Math.round(170 * Math.pow(intensity, 1.15)), 0, 255);
      const b = clamp(Math.round(52 * Math.pow(intensity, 2.0)), 0, 255);
      const a = clamp(Math.round(235 * Math.pow(intensity, 0.9)), 0, 255);

      const idx = (y * width + x) * 4;
      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = a;
    }
  }

  return writePngFile('templates/overlays/film_burn_leak.png', width, height, pixels);
}

function generatePanelIcon(relPath, isLight) {
  const size = 46;
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const inPad = x >= 5 && x < size - 5 && y >= 5 && y < size - 5;
      if (!inPad) {
        pixels[idx + 3] = 0;
        continue;
      }
      const dx = Math.min(x - 5, size - 6 - x);
      const dy = Math.min(y - 5, size - 6 - y);
      const corner = dx < 5 && dy < 5 && Math.hypot(5 - dx, 5 - dy) > 5;
      if (corner) {
        pixels[idx + 3] = 0;
        continue;
      }
      // Diagonal accent gradient matching EditFlow Pro badge
      const t = (x + y) / (size * 2);
      const r = isLight ? Math.round(59 + t * 20) : Math.round(37 + t * 30);
      const g = isLight ? Math.round(130 + t * 50) : Math.round(99 + t * 65);
      const b = isLight ? 246 : 235;
      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = 255;

      // Simple minimalist "E" bars
      const isLeftBar = x >= 15 && x <= 19 && y >= 14 && y <= 31;
      const isTopBar = x >= 15 && x <= 30 && y >= 14 && y <= 18;
      const isMidBar = x >= 15 && x <= 27 && y >= 21 && y <= 24;
      const isBotBar = x >= 15 && x <= 30 && y >= 27 && y <= 31;
      if (isLeftBar || isTopBar || isMidBar || isBotBar) {
        pixels[idx] = 255;
        pixels[idx + 1] = 255;
        pixels[idx + 2] = 255;
      }
    }
  }
  return writePngFile(relPath, size, size, pixels);
}

function main() {
  ensureDir(path.join(ASSETS_DIR, 'clipboard'));
  ensureDir(path.join(ASSETS_DIR, 'templates', 'overlays'));
  ensureDir(path.join(ASSETS_DIR, 'icons'));

  const sfx = {
    whoosh: [
      writeWavFile(
        'sfx/whoosh/whoosh_soft.wav',
        synthWhoosh({
          durationSec: 0.65,
          peakFreqStart: 180,
          peakFreqEnd: 1350,
          peakPos: 0.45,
          q: 0.28,
          seed: 101,
          gain: 0.9,
        })
      ),
      writeWavFile(
        'sfx/whoosh/whoosh_fast.wav',
        synthWhoosh({
          durationSec: 0.35,
          peakFreqStart: 280,
          peakFreqEnd: 2600,
          peakPos: 0.38,
          q: 0.24,
          seed: 202,
          gain: 1.05,
        })
      ),
    ],
    'ui-click': [writeWavFile('sfx/ui-click/click_crisp.wav', synthClick())],
    pop: [writeWavFile('sfx/pop/pop_bubble.wav', synthPop())],
    riser: [writeWavFile('sfx/riser/riser_short.wav', synthRiser())],
    impact: [writeWavFile('sfx/impact/impact_sub.wav', synthImpactSub())],
    shutter: [writeWavFile('sfx/shutter/shutter.wav', synthShutter())],
    glitch: [writeWavFile('sfx/glitch/glitch.wav', synthGlitch())],
    beep: [writeWavFile('sfx/beep/beep.wav', synthBeep())],
    stamp: [writeWavFile('sfx/stamp/stamp.wav', synthStamp())],
    tick: [writeWavFile('sfx/tick/tick.wav', synthTick())],
    'card-flip': [writeWavFile('sfx/card-flip/card_flip_soft.wav', synthCardFlipSoft())],
    highlighter: [writeWavFile('sfx/highlighter/marker_swipe.wav', synthMarkerSwipe())],
  };

  const overlays = {
    paper_texture: generatePaperTexturePng(),
    film_burn_leak: generateFilmBurnLeakPng(),
    ali_cream_bg: generateAliCreamBgPng(),
  };

  const icons = {
    dark: generatePanelIcon('icons/icon-dark.png', false),
    light: generatePanelIcon('icons/icon-light.png', true),
  };

  const manifest = {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    generator: 'scripts/generate-assets.mjs',
    sfx,
    overlays,
    icons,
    clipboardDir: 'assets/clipboard',
  };

  const manifestPath = path.join(ASSETS_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log('Generated EditFlow Pro starter assets successfully:');
  for (const [category, items] of Object.entries(sfx)) {
    for (const item of items) {
      console.log(`  [SFX:${category}] ${item.path} (${item.bytes} bytes, ${item.durationSec}s)`);
    }
  }
  for (const [name, item] of Object.entries(overlays)) {
    console.log(`  [OVERLAY:${name}] ${item.path} (${item.bytes} bytes, ${item.width}x${item.height})`);
  }
  console.log(`  [MANIFEST] assets/manifest.json`);
}

main();
