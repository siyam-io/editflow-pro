import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'story_01_honeypot');
const SR = 48000;

for (const sub of ['broll', 'overlays', 'graphics', 'sfx', 'bgm', 'fonts']) {
  fs.mkdirSync(path.join(OUT, sub), { recursive: true });
}

function createRng(seed = 1947) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function writeWav(relPath, channelsData) {
  const numChannels = channelsData.length;
  const numSamples = channelsData[0].length;
  const bitDepth = 16;
  const blockAlign = (numChannels * bitDepth) / 8;
  const byteRate = SR * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitDepth, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = clamp(channelsData[ch][i], -1, 1);
      buf.writeInt16LE(s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), offset);
      offset += 2;
    }
  }
  const full = path.join(OUT, relPath);
  fs.writeFileSync(full, buf);
  return { file: relPath, bytes: buf.length, durationSec: Number((numSamples / SR).toFixed(3)) };
}

// --- Pure PNG encoder ---
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
  const tb = Buffer.from(type, 'ascii');
  const lb = Buffer.alloc(4);
  lb.writeUInt32BE(data.length, 0);
  const cb = Buffer.alloc(4);
  cb.writeUInt32BE(crc32(Buffer.concat([tb, data])), 0);
  return Buffer.concat([lb, tb, data, cb]);
};
function writePng(relPath, width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(path.join(OUT, relPath), png);
  return png.length;
}

async function downloadFile(url, relPath, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr = await res.arrayBuffer();
    const buf = Buffer.from(arr);
    if (buf.length < 1024) throw new Error('File too small');
    fs.writeFileSync(path.join(OUT, relPath), buf);
    return { ok: true, bytes: buf.length };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

// --- 1. FONTS (Google Fonts GitHub raw) ---
async function fetchFonts(manifest) {
  const fonts = [
    {
      rel: 'fonts/CourierPrime-Regular.ttf',
      url: 'https://github.com/google/fonts/raw/main/ofl/courierprime/CourierPrime-Regular.ttf',
      tc: '00:35-01:42',
    },
    {
      rel: 'fonts/CourierPrime-Bold.ttf',
      url: 'https://github.com/google/fonts/raw/main/ofl/courierprime/CourierPrime-Bold.ttf',
      tc: '00:35-01:42',
    },
    {
      rel: 'fonts/BebasNeue-Regular.ttf',
      url: 'https://github.com/google/fonts/raw/main/ofl/bebasneue/BebasNeue-Regular.ttf',
      tc: '00:35-01:42',
    },
  ];
  for (const f of fonts) {
    const r = await downloadFile(f.url, f.rel, 20000);
    if (r.ok) {
      manifest.push({ path: f.rel, method: 'scraped', source: 'Google Fonts GitHub', timecode: f.tc, note: 'OK' });
    } else {
      // Fallback copy from Windows fonts if network blocked
      const winFallback = f.rel.includes('Courier')
        ? 'C:\\Windows\\Fonts\\cour.ttf'
        : 'C:\\Windows\\Fonts\\impact.ttf';
      if (fs.existsSync(winFallback)) {
        fs.copyFileSync(winFallback, path.join(OUT, f.rel));
        manifest.push({ path: f.rel, method: 'generated', source: 'Windows font fallback', timecode: f.tc, note: `Fallback (${r.error})` });
      }
    }
  }
}

// --- 2. B-ROLL: 1947 B&W Archival Footage ---
async function acquireArchivalBroll(manifest) {
  const outRel = 'broll/cia_1947_archival.mp4';
  const outFull = path.join(OUT, outRel);
  const rawTmp = path.join(OUT, 'broll', '_archive_raw.mp4');

  let scrapedOk = false;
  try {
    // Public domain Prelinger / US Gov archival film on Internet Archive
    const searchUrl =
      'https://archive.org/advancedsearch.php?q=washington+dc+1940s+OR+1950s+AND+mediatype:movies+AND+format:MPEG4&fl[]=identifier&rows=3&output=json';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const sRes = await fetch(searchUrl, { signal: ctrl.signal });
    clearTimeout(timer);
    if (sRes.ok) {
      const data = await sRes.json();
      const docs = data?.response?.docs || [];
      for (const doc of docs) {
        if (!doc.identifier) continue;
        const metaRes = await fetch(`https://archive.org/metadata/${doc.identifier}/files`);
        if (!metaRes.ok) continue;
        const meta = await metaRes.json();
        const mp4 = (meta?.result || []).find(
          (fl) => fl.name && /\.mp4$/i.test(fl.name) && Number(fl.size || 0) > 200000 && Number(fl.size || 0) < 40000000
        );
        if (mp4) {
          const dlUrl = `https://archive.org/download/${doc.identifier}/${encodeURIComponent(mp4.name)}`;
          const dl = await downloadFile(dlUrl, 'broll/_archive_raw.mp4', 25000);
          if (dl.ok) {
            execFileSync('ffmpeg', [
              '-y', '-hide_banner', '-loglevel', 'error',
              '-i', rawTmp,
              '-t', '12',
              '-vf', 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,hue=s=0,eq=contrast=1.22:brightness=-0.04,noise=alls=14:allf=t',
              '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '22',
              outFull,
            ]);
            fs.unlinkSync(rawTmp);
            scrapedOk = true;
            manifest.push({
              path: outRel,
              method: 'scraped',
              source: `archive.org/${doc.identifier}`,
              timecode: '00:35-00:47',
              note: 'Public Domain archival B&W 1080p clip',
            });
            break;
          }
        }
      }
    }
  } catch {
    if (fs.existsSync(rawTmp)) fs.unlinkSync(rawTmp);
  }

  if (!scrapedOk) {
    // Programmatic 1947 B&W classified dossier archival film fallback
    const paperPath = path.join(OUT, 'overlays', 'paper_texture_dark.png');
    const fontEsc = path.join(OUT, 'fonts', 'CourierPrime-Bold.ttf').replace(/\\/g, '/').replace(/:/g, '\\:');
    execFileSync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-loop', '1', '-i', paperPath,
      '-t', '12',
      '-vf',
      `scale=2200:1240,crop=1920:1080:x='140+80*sin(t*0.4)':y='80+40*cos(t*0.3)',hue=s=0,eq=contrast=1.35:brightness=-0.06,vignette=PI/4,noise=alls=18:allf=t,drawtext=fontfile='${fontEsc}':text='WASHINGTON D.C. 1947 - ARCHIVE FILE 047-B':fontcolor=white@0.78:fontsize=44:x=(w-text_w)/2:y=h-120`,
      '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '22',
      outFull,
    ]);
    manifest.push({
      path: outRel,
      method: 'generated',
      source: 'ffmpeg archival dossier generator',
      timecode: '00:35-00:47',
      note: 'Fallback generated B&W archival reel (swap with real DC footage if desired)',
    });
  }
}

// --- 3. OVERLAYS ---
function generatePaperTextureDark(manifest) {
  const w = 1920, h = 1080;
  const px = Buffer.alloc(w * h * 4);
  const rng = createRng(1947);
  for (let y = 0; y < h; y++) {
    const ny = y / h - 0.5;
    for (let x = 0; x < w; x++) {
      const nx = x / w - 0.5;
      const vig = clamp(1 - Math.hypot(nx, ny) * 0.78, 0.35, 1);
      const crease = Math.abs(Math.sin(x * 0.008 + y * 0.005)) * 10 + Math.abs(Math.cos(x * 0.004 - y * 0.011)) * 8;
      const grain = (rng() - 0.5) * 28;
      const base = (34 + crease + grain) * vig;
      const i = (y * w + x) * 4;
      px[i] = clamp(Math.round(base + 8), 0, 255);
      px[i + 1] = clamp(Math.round(base + 4), 0, 255);
      px[i + 2] = clamp(Math.round(base - 2), 0, 255);
      px[i + 3] = 255;
    }
  }
  writePng('overlays/paper_texture_dark.png', w, h, px);
  manifest.push({ path: 'overlays/paper_texture_dark.png', method: 'generated', source: 'procedural PNG', timecode: '00:35-01:42', note: '1920x1080 dark dossier texture' });
}

function generateFilmGrainVideo(manifest) {
  const outFull = path.join(OUT, 'overlays', 'film_grain_1080p.mp4');
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=#141414:s=1920x1080:r=24:d=10',
    '-vf', 'noise=alls=24:allf=t+u,eq=contrast=1.15',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '24',
    outFull,
  ]);
  manifest.push({ path: 'overlays/film_grain_1080p.mp4', method: 'generated', source: 'ffmpeg noise filter', timecode: '00:35-01:42', note: '10s subtle dark film grain overlay (set blend mode to Overlay/Screen)' });
}

// --- 4. GRAPHICS (SVG & Transparent PNG) ---
function generateGraphics(manifest) {
  const svgs = [
    {
      rel: 'graphics/agent_silhouette.svg',
      tc: '00:48-01:05',
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080">
  <g fill="#E5E7EB">
    <path d="M250 370 L830 370 C815 320 710 300 660 285 L625 180 C600 130 480 130 455 180 L420 285 C370 300 265 320 250 370 Z"/>
    <ellipse cx="540" cy="485" rx="145" ry="155" fill="#111827"/>
    <path d="M360 465 L720 465 L700 505 C640 520 595 520 540 495 C485 520 440 520 380 505 Z" fill="#1F2937"/>
    <path d="M200 1010 L260 710 C320 650 420 620 540 620 C660 620 760 650 820 710 L880 1010 Z"/>
    <path d="M445 620 L540 820 L635 620 L585 620 L540 735 L495 620 Z" fill="#111827"/>
  </g>
</svg>`,
    },
    {
      rel: 'graphics/politician_silhouette.svg',
      tc: '01:05-01:20',
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080">
  <g fill="#E5E7EB">
    <circle cx="540" cy="300" r="145"/>
    <path d="M205 1020 L255 695 C305 585 415 535 540 535 C665 535 775 585 825 695 L875 1020 Z"/>
    <polygon points="480,545 540,785 600,545 570,545 540,660 510,545" fill="#111827"/>
    <polygon points="525,600 555,600 568,850 540,910 512,850" fill="#DC2626"/>
  </g>
</svg>`,
    },
    {
      rel: 'graphics/icon_violence.svg',
      tc: '01:12-01:22',
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080" fill="none">
  <circle cx="540" cy="540" r="340" stroke="#EF4444" stroke-width="46"/>
  <circle cx="540" cy="540" r="160" stroke="#EF4444" stroke-width="32"/>
  <circle cx="540" cy="540" r="36" fill="#EF4444"/>
  <line x1="540" y1="80" x2="540" y2="330" stroke="#EF4444" stroke-width="42" stroke-linecap="round"/>
  <line x1="540" y1="750" x2="540" y2="1000" stroke="#EF4444" stroke-width="42" stroke-linecap="round"/>
  <line x1="80" y1="540" x2="330" y2="540" stroke="#EF4444" stroke-width="42" stroke-linecap="round"/>
  <line x1="750" y1="540" x2="1000" y2="540" stroke="#EF4444" stroke-width="42" stroke-linecap="round"/>
</svg>`,
    },
    {
      rel: 'graphics/icon_exposure.svg',
      tc: '01:22-01:36',
      content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080" fill="none">
  <path d="M90 540 C220 270 860 270 990 540 C860 810 220 810 90 540 Z" stroke="#F8FAFC" stroke-width="46" stroke-linejoin="round"/>
  <circle cx="540" cy="540" r="145" stroke="#FACC15" stroke-width="40"/>
  <circle cx="540" cy="540" r="58" fill="#F8FAFC"/>
  <circle cx="578" cy="505" r="22" fill="#0F172A"/>
</svg>`,
    },
  ];
  for (const s of svgs) {
    fs.writeFileSync(path.join(OUT, s.rel), s.content, 'utf8');
    manifest.push({ path: s.rel, method: 'generated', source: 'procedural vector SVG', timecode: s.tc, note: '1080x1080 transparent SVG' });
  }

  // Generate transparent Polaroid frame + Classified Stamp via PowerShell System.Drawing
  const polaroidPath = path.join(OUT, 'graphics', 'polaroid_frame.png').replace(/\\/g, '\\');
  const stampPath = path.join(OUT, 'graphics', 'classified_stamp.png').replace(/\\/g, '\\');
  const psScript = `
Add-Type -AssemblyName System.Drawing;

# 1. Polaroid Frame (1080x1320 transparent)
$bmp = New-Object System.Drawing.Bitmap(1080, 1320);
$g = [System.Drawing.Graphics]::FromImage($bmp);
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias;
$g.Clear([System.Drawing.Color]::Transparent);
$shadow = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(90, 0, 0, 0));
$g.FillRectangle($shadow, 96, 86, 920, 1170);
$paper = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 244, 240, 232));
$g.FillRectangle($paper, 80, 70, 920, 1170);
$innerBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 26, 29, 36));
$g.FillRectangle($innerBg, 136, 126, 808, 860);
# Clip silhouette strictly inside the photo window
$g.SetClip((New-Object System.Drawing.Rectangle(136, 126, 808, 860)));
$sil1 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(95, 10, 12, 16));
$g.FillEllipse($sil1, 390, 275, 300, 320);
$g.FillEllipse($sil1, 220, 585, 640, 480);
$sil2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(165, 8, 10, 12));
$g.FillEllipse($sil2, 420, 305, 240, 260);
$g.FillEllipse($sil2, 260, 620, 560, 420);
$g.ResetClip();
$bmp.Save('${polaroidPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png);
$g.Dispose(); $bmp.Dispose();

# 2. Distressed Red CLASSIFIED Stamp (1400x480 transparent)
$sb = New-Object System.Drawing.Bitmap(1400, 480);
$sg = [System.Drawing.Graphics]::FromImage($sb);
$sg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias;
$sg.Clear([System.Drawing.Color]::Transparent);
$red = [System.Drawing.Color]::FromArgb(238, 205, 28, 28);
$fill = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(28, 205, 28, 28));
$penOuter = New-Object System.Drawing.Pen($red, 22);
$penInner = New-Object System.Drawing.Pen($red, 7);
$sg.TranslateTransform(700, 240);
$sg.RotateTransform(-5);
$sg.TranslateTransform(-700, -240);
$sg.FillRectangle($fill, 90, 80, 1220, 320);
$sg.DrawRectangle($penOuter, 90, 80, 1220, 320);
$sg.DrawRectangle($penInner, 124, 114, 1152, 252);
$font = New-Object System.Drawing.Font('Impact', 138, [System.Drawing.FontStyle]::Regular);
$brush = New-Object System.Drawing.SolidBrush($red);
$sf = New-Object System.Drawing.StringFormat;
$sf.Alignment = [System.Drawing.StringAlignment]::Center;
$sf.LineAlignment = [System.Drawing.StringAlignment]::Center;
$sg.DrawString('CLASSIFIED', $font, $brush, (New-Object System.Drawing.RectangleF(90, 80, 1220, 320)), $sf);
# Distressed ink flecks
$rand = New-Object System.Random(1947);
$erase = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(0, 0, 0, 0));
$sg.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy;
for ($k = 0; $k -lt 420; $k++) {
  $rx = $rand.Next(80, 1320);
  $ry = $rand.Next(70, 410);
  $rs = $rand.Next(3, 13);
  $sg.FillEllipse($erase, $rx, $ry, $rs, $rs);
}
$sb.Save('${stampPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png);
$sg.Dispose(); $sb.Dispose();
`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], { windowsHide: true });
  manifest.push({ path: 'graphics/polaroid_frame.png', method: 'generated', source: 'System.Drawing PNG', timecode: '00:50-01:10', note: '1080x1320 transparent Polaroid frame with blurred silhouette' });
  manifest.push({ path: 'graphics/classified_stamp.png', method: 'generated', source: 'System.Drawing PNG', timecode: '01:28-01:36', note: '1400x480 distressed red CLASSIFIED stamp' });
}

// --- 5. SYNTHESIZED 48kHz SFX (12 files) ---
function svfBand(noise, fc, q, state) {
  const f = 2 * Math.sin((Math.PI * clamp(fc, 80, SR * 0.4)) / SR);
  state.low += f * state.band;
  const high = noise - state.low - q * state.band;
  state.band += f * high;
  return state.band;
}

function generateSfx(manifest) {
  const rng = createRng(9999);

  // 10. paper_flip.wav
  {
    const n = Math.floor(SR * 0.28), out = new Float32Array(n), st = { low: 0, band: 0 };
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const b = svfBand(rng() * 2 - 1, 900 + 2400 * Math.sin(Math.PI * t), 0.35, st);
      out[i] = clamp(b * Math.pow(Math.sin(Math.PI * t), 1.3) * 1.4, -1, 1);
    }
    writeWav('sfx/paper_flip.wav', [out]);
    manifest.push({ path: 'sfx/paper_flip.wav', method: 'generated', source: '48kHz DSP synth', timecode: '00:36', note: 'Crisp paper flip' });
  }

  // 11. typewriter_fast.wav
  {
    const n = Math.floor(SR * 1.6), out = new Float32Array(n);
    const hits = [0.05, 0.14, 0.22, 0.31, 0.42, 0.50, 0.59, 0.68, 0.79, 0.87, 0.96, 1.07, 1.15, 1.25, 1.38];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let v = 0;
      for (const h of hits) {
        const dt = t - h;
        if (dt >= 0 && dt < 0.04) {
          v += (Math.sin(2 * Math.PI * 1950 * dt) * 0.4 + (rng() * 2 - 1) * 0.7) * Math.exp(-dt * 240);
        }
      }
      out[i] = clamp(v * 0.85, -1, 1);
    }
    writeWav('sfx/typewriter_fast.wav', [out]);
    manifest.push({ path: 'sfx/typewriter_fast.wav', method: 'generated', source: '48kHz DSP synth', timecode: '00:38-00:44', note: 'Fast mechanical typewriter burst' });
  }

  // 12. sub_bass_hit.wav (~60Hz drop)
  {
    const n = Math.floor(SR * 1.15), out = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (2 * Math.PI * (42 + 95 * Math.exp(-t * 14))) / SR;
      const env = clamp(t / 0.006, 0, 1) * Math.exp(-t * 3.1);
      out[i] = Math.tanh(Math.sin(ph) * env * 1.5) * 0.95;
    }
    writeWav('sfx/sub_bass_hit.wav', [out]);
    manifest.push({ path: 'sfx/sub_bass_hit.wav', method: 'generated', source: '48kHz DSP synth', timecode: '00:35 / 01:30', note: 'Deep 60Hz sub bass thud' });
  }

  // 13. film_projector_click.wav
  {
    const n = Math.floor(SR * 1.8), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const frameT = t % (1 / 18);
      const click = (Math.sin(2 * Math.PI * 1400 * frameT) * 0.5 + (rng() * 2 - 1) * 0.5) * Math.exp(-frameT * 320);
      const hum = Math.sin(2 * Math.PI * 60 * t) * 0.05;
      out[i] = clamp(click * 0.75 + hum, -1, 1);
    }
    writeWav('sfx/film_projector_click.wav', [out]);
    manifest.push({ path: 'sfx/film_projector_click.wav', method: 'generated', source: '48kHz DSP synth', timecode: '00:35-00:42', note: '18fps vintage projector chatter' });
  }

  // 14. paper_rustle.wav
  {
    const n = Math.floor(SR * 0.75), out = new Float32Array(n), st = { low: 0, band: 0 };
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const mod = 0.5 + 0.5 * Math.sin(t * Math.PI * 15) * Math.sin(t * Math.PI * 7);
      const b = svfBand(rng() * 2 - 1, 2100 + 900 * Math.sin(t * 25), 0.3, st);
      out[i] = clamp(b * mod * Math.sin(Math.PI * t) * 1.25, -1, 1);
    }
    writeWav('sfx/paper_rustle.wav', [out]);
    manifest.push({ path: 'sfx/paper_rustle.wav', method: 'generated', source: '48kHz DSP synth', timecode: '00:52', note: 'Dossier paper rustle' });
  }

  // 15. mechanical_click.wav
  {
    const n = Math.floor(SR * 0.08), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      out[i] = clamp((Math.sin(2 * Math.PI * 2600 * t) * 0.55 + (rng() * 2 - 1) * 0.45) * Math.exp(-t * 180) * 0.9, -1, 1);
    }
    writeWav('sfx/mechanical_click.wav', [out]);
    manifest.push({ path: 'sfx/mechanical_click.wav', method: 'generated', source: '48kHz DSP synth', timecode: '01:02', note: 'Sharp mechanical latch click' });
  }

  // 16. heavy_whoosh.wav
  {
    const n = Math.floor(SR * 0.85), out = new Float32Array(n), st = { low: 0, band: 0 };
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const b = svfBand(rng() * 2 - 1, 120 + 1100 * Math.sin(Math.PI * t), 0.25, st);
      const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 1.7);
      out[i] = Math.tanh(b * env * 2.2) * 0.92;
    }
    writeWav('sfx/heavy_whoosh.wav', [out]);
    manifest.push({ path: 'sfx/heavy_whoosh.wav', method: 'generated', source: '48kHz DSP synth', timecode: '01:05', note: 'Heavy low-mid transition whoosh' });
  }

  // 17. error_buzz_soft.wav
  {
    const n = Math.floor(SR * 0.34), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = clamp(t / 0.015, 0, 1) * clamp((0.34 - t) / 0.05, 0, 1);
      out[i] = clamp((Math.sin(2 * Math.PI * 160 * t) * 0.5 + Math.sin(2 * Math.PI * 240 * t) * 0.22) * env * 0.72, -1, 1);
    }
    writeWav('sfx/error_buzz_soft.wav', [out]);
    manifest.push({ path: 'sfx/error_buzz_soft.wav', method: 'generated', source: '48kHz DSP synth', timecode: '01:14', note: 'Soft muted error buzz' });
  }

  // 18. ui_pop_swoosh.wav
  {
    const n = Math.floor(SR * 0.22), out = new Float32Array(n), st = { low: 0, band: 0 };
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (2 * Math.PI * (380 + 520 * Math.exp(-t * 24))) / SR;
      const pop = Math.sin(ph) * Math.exp(-t * 28) * 0.75;
      const air = svfBand(rng() * 2 - 1, 1400 + 2000 * (t / 0.22), 0.3, st) * Math.sin(Math.PI * (t / 0.22)) * 0.5;
      out[i] = clamp(pop + air, -1, 1);
    }
    writeWav('sfx/ui_pop_swoosh.wav', [out]);
    manifest.push({ path: 'sfx/ui_pop_swoosh.wav', method: 'generated', source: '48kHz DSP synth', timecode: '01:18', note: 'Crisp UI pop + soft air swoosh' });
  }

  // 19. digital_target_beep.wav
  {
    const n = Math.floor(SR * 0.42), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const b1 = t < 0.14 ? Math.sin(2 * Math.PI * 1680 * t) * Math.exp(-t * 14) : 0;
      const b2 = t >= 0.18 && t < 0.38 ? Math.sin(2 * Math.PI * 2120 * (t - 0.18)) * Math.exp(-(t - 0.18) * 16) : 0;
      out[i] = clamp((b1 + b2) * 0.72, -1, 1);
    }
    writeWav('sfx/digital_target_beep.wav', [out]);
    manifest.push({ path: 'sfx/digital_target_beep.wav', method: 'generated', source: '48kHz DSP synth', timecode: '01:22', note: 'Dual target-lock digital beep' });
  }

  // 20. dslr_shutter_3x.wav
  {
    const n = Math.floor(SR * 0.72), out = new Float32Array(n);
    const triggers = [0.02, 0.25, 0.48];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let v = 0;
      for (const tr of triggers) {
        const dt = t - tr;
        if (dt >= 0 && dt < 0.16) {
          const nse = rng() * 2 - 1;
          v += Math.exp(-dt * 190) * (nse * 0.7 + Math.sin(2 * Math.PI * 1800 * dt) * 0.3);
          const dt2 = dt - 0.05;
          if (dt2 > 0) v += Math.exp(-dt2 * 160) * (nse * 0.8 + Math.sin(2 * Math.PI * 1200 * dt2) * 0.2) * 0.8;
        }
      }
      out[i] = clamp(v * 0.88, -1, 1);
    }
    writeWav('sfx/dslr_shutter_3x.wav', [out]);
    manifest.push({ path: 'sfx/dslr_shutter_3x.wav', method: 'generated', source: '48kHz DSP synth', timecode: '01:26', note: '3 rapid DSLR shutter clicks' });
  }

  // 21. card_slap_wood.wav
  {
    const n = Math.floor(SR * 0.26), out = new Float32Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const nse = rng() * 2 - 1;
      lp = lp * 0.78 + nse * 0.22;
      const wood = Math.sin(2 * Math.PI * (140 + 180 * Math.exp(-t * 40)) * t) * Math.exp(-t * 28) * 0.6;
      const slap = lp * Math.exp(-t * 68) * 1.4;
      out[i] = Math.tanh((wood + slap) * 1.2) * 0.9;
    }
    writeWav('sfx/card_slap_wood.wav', [out]);
    manifest.push({ path: 'sfx/card_slap_wood.wav', method: 'generated', source: '48kHz DSP synth', timecode: '01:32', note: 'Polaroid/card slap onto wood table' });
  }
}

// --- 6. BGM (48kHz Stereo WAV, 48s each) ---
function generateBgm(manifest) {
  const dur = 48;
  const n = Math.floor(SR * dur);

  // 22. dark_thriller_drone.wav
  {
    const L = new Float32Array(n), R = new Float32Array(n);
    const rng = createRng(4700);
    const stL = { low: 0, band: 0 }, stR = { low: 0, band: 0 };
    let p1 = 0, p2 = 0, p3 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const lfo = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.08 * t);
      p1 += (2 * Math.PI * 46.25) / SR; // F#1 dark pedal
      p2 += (2 * Math.PI * 69.30) / SR; // C#2 fifth
      p3 += (2 * Math.PI * (46.55 + 0.2 * Math.sin(t * 0.2))) / SR; // detuned tension
      const tone = (Math.sin(p1) * 0.34 + Math.sin(p2) * 0.14 + Math.sin(p3) * 0.2) * lfo;
      const airL = svfBand(rng() * 2 - 1, 210 + 90 * Math.sin(t * 0.11), 0.35, stL) * 0.22;
      const airR = svfBand(rng() * 2 - 1, 230 + 90 * Math.cos(t * 0.09), 0.35, stR) * 0.22;
      const fade = clamp(t / 2.0, 0, 1) * clamp((dur - t) / 2.5, 0, 1);
      L[i] = Math.tanh((tone + airL) * fade) * 0.85;
      R[i] = Math.tanh((tone + airR) * fade) * 0.85;
    }
    writeWav('bgm/dark_thriller_drone.wav', [L, R]);
    manifest.push({ path: 'bgm/dark_thriller_drone.wav', method: 'generated', source: '48kHz stereo DSP', timecode: '00:35-01:42', note: '48s dark thriller ambient drone (no vocals)' });
  }

  // 23. sneaky_spy_jazz.wav (pizzicato walking bass stealth loop)
  {
    const L = new Float32Array(n), R = new Float32Array(n);
    const beatSec = 60 / 108;
    const bassNotes = [82.41, 98.0, 110.0, 103.83, 98.0, 123.47, 116.54, 110.0]; // Em sneaky chromatic walk
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const beatIdx = Math.floor(t / beatSec);
      const localT = t % beatSec;
      const freq = bassNotes[beatIdx % bassNotes.length];
      // Plucked upright bass envelope
      const pluck = (Math.sin(2 * Math.PI * freq * localT) * 0.65 + Math.sin(4 * Math.PI * freq * localT) * 0.25) * Math.exp(-localT * 6.5);
      // Soft stealth finger snap on beats 2 & 4
      const snap = (beatIdx % 2 === 1 && localT < 0.05) ? Math.sin(2 * Math.PI * 1900 * localT) * Math.exp(-localT * 95) * 0.14 : 0;
      const fade = clamp(t / 1.0, 0, 1) * clamp((dur - t) / 1.5, 0, 1);
      const v = clamp((pluck * 0.62 + snap) * fade, -1, 1);
      L[i] = v;
      R[i] = v * 0.96;
    }
    writeWav('bgm/sneaky_spy_jazz.wav', [L, R]);
    manifest.push({ path: 'bgm/sneaky_spy_jazz.wav', method: 'generated', source: '48kHz stereo DSP', timecode: '00:50-01:28', note: '48s stealth pizzicato spy jazz loop (no vocals)' });
  }
}

// --- 7. VALIDATE WITH FFPROBE ---
function probeFile(relPath) {
  const full = path.join(OUT, relPath);
  if (!fs.existsSync(full)) return { exists: false, bytes: 0 };
  const bytes = fs.statSync(full).size;
  if (/\.(mp4|wav|mp3)$/i.test(relPath)) {
    try {
      const out = execFileSync('ffprobe', [
        '-v', 'error', '-show_entries', 'format=duration:stream=width,height,sample_rate,channels',
        '-of', 'json', full,
      ]).toString();
      const info = JSON.parse(out);
      const stream = info.streams?.[0] || {};
      return {
        exists: true,
        bytes,
        durationSec: info.format?.duration ? Number(Number(info.format.duration).toFixed(2)) : undefined,
        resolution: stream.width ? `${stream.width}x${stream.height}` : undefined,
        sampleRate: stream.sample_rate ? Number(stream.sample_rate) : undefined,
        channels: stream.channels,
      };
    } catch {
      return { exists: true, bytes, valid: false };
    }
  }
  return { exists: true, bytes, valid: bytes > 0 };
}

async function main() {
  const manifest = [];
  generatePaperTextureDark(manifest);
  generateFilmGrainVideo(manifest);
  generateGraphics(manifest);
  generateSfx(manifest);
  generateBgm(manifest);
  await fetchFonts(manifest);
  await acquireArchivalBroll(manifest);

  const verified = manifest.map((item) => ({
    ...item,
    ...probeFile(item.path),
  }));

  const doc = {
    project: 'CIA Honesty Box — Story 1 (00:35–01:42)',
    generatedAt: new Date().toISOString(),
    totalAssets: verified.length,
    assets: verified,
  };
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(doc, null, 2) + '\n', 'utf8');

  console.log(`\n=== STORY 01 ASSET PIPELINE COMPLETE (${verified.length} files) ===`);
  for (const a of verified) {
    const meta = a.resolution || (a.sampleRate ? `${a.sampleRate}Hz ${a.channels}ch ${a.durationSec}s` : `${a.bytes}B`);
    console.log(`[${a.method.toUpperCase().padEnd(9)}] ${a.path.padEnd(36)} ${meta}`);
  }
}

main();
