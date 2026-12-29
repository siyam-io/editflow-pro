import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROFILES_PATH = path.resolve(__dirname, '..', 'profiles', 'defaultProfiles.json');

const BRIDGE_PORTS = [4848, 4849];
const REQUEST_TIMEOUT_MS = 120000;

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { ok: false, error: `Non-JSON response from bridge: ${text}` };
    }
    return { status: res.status, ok: res.ok, body: json };
  } finally {
    clearTimeout(timer);
  }
}

async function discoverHosts() {
  const found = [];
  for (const port of BRIDGE_PORTS) {
    try {
      const res = await fetchJsonWithTimeout(`http://127.0.0.1:${port}/health`, { method: 'GET' }, 1500);
      if (res.ok && res.body?.ok) {
        found.push({
          port,
          host: res.body.host,
          activeProfileId: res.body.activeProfileId,
          activeProfileName: res.body.activeProfileName,
        });
      }
    } catch {
      // Port not listening
    }
  }
  return found;
}

function noHostError(targetHost) {
  const appHint =
    targetHost === 'PPRO'
      ? 'Adobe Premiere Pro 2026'
      : targetHost === 'AEFT'
        ? 'Adobe After Effects 2026'
        : 'Adobe Premiere Pro 2026 or After Effects 2026';
  return (
    `EditFlow Pro bridge is not reachable on ports 4848/4849 for ${appHint}. ` +
    `Please open ${appHint} and launch Window -> Extensions -> EditFlow Pro, then try again.`
  );
}

async function callBridge(action, payload = {}, targetHost) {
  const hosts = await discoverHosts();
  if (hosts.length === 0) {
    return { ok: false, error: noHostError(targetHost) };
  }

  let selected = hosts[0];
  if (targetHost) {
    const matched = hosts.find((h) => h.host === targetHost);
    if (!matched) {
      return { ok: false, error: noHostError(targetHost) };
    }
    selected = matched;
  }

  try {
    const res = await fetchJsonWithTimeout(
      `http://127.0.0.1:${selected.port}/execute`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload }),
      },
      REQUEST_TIMEOUT_MS
    );
    return {
      ...res.body,
      _bridge: { host: selected.host, port: selected.port },
    };
  } catch (err) {
    return {
      ok: false,
      error: `Failed communicating with EditFlow Pro bridge on port ${selected.port}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function formatToolResult(result) {
  return {
    isError: result.ok === false,
    content: [
      {
        type: 'text',
        text: JSON.stringify(result, null, 2),
      },
    ],
  };
}

const server = new McpServer({
  name: 'editflow-pro',
  version: '1.0.0',
});

const targetHostSchema = z
  .enum(['PPRO', 'AEFT'])
  .optional()
  .describe('Optional target Adobe host: "PPRO" (Premiere Pro) or "AEFT" (After Effects).');

// --- READ TOOLS ---

server.tool(
  'get_host_status',
  'Check connected Adobe Premiere Pro / After Effects EditFlow Pro bridge host(s), ports, and active client profile.',
  {},
  async () => {
    const hosts = await discoverHosts();
    if (hosts.length === 0) {
      return formatToolResult({ ok: false, hosts: [], error: noHostError() });
    }
    return formatToolResult({ ok: true, hosts });
  }
);

server.tool(
  'get_timeline_state',
  'Read active sequence (Premiere Pro) or composition (After Effects): name, resolution, fps, duration, playhead position, markers, clips on V1/V2/A1, or AE layers.',
  { targetHost: targetHostSchema },
  async ({ targetHost }) => {
    const res = await callBridge('get_timeline_state', {}, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'list_client_profiles',
  'List all available EditFlow Pro client brand profiles (colors, fonts, default transitions, SFX gain) from profiles/defaultProfiles.json.',
  {},
  async () => {
    try {
      const raw = fs.readFileSync(PROFILES_PATH, 'utf8');
      const profiles = JSON.parse(raw);
      return formatToolResult({ ok: true, count: profiles.length, profiles });
    } catch (err) {
      return formatToolResult({
        ok: false,
        error: `Failed to read profiles/defaultProfiles.json: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
);

// --- ACTION TOOLS ---

server.tool(
  'set_client_profile',
  'Switch the active EditFlow Pro client brand profile (colors, fonts, defaults).',
  {
    profileId: z.string().min(1).describe('Profile ID from list_client_profiles (e.g., "health-data", "finance-retirement", "real-estate-retention", "minimal-editorial", "tech-saas-walkthrough").'),
    targetHost: targetHostSchema,
  },
  async ({ profileId, targetHost }) => {
    const res = await callBridge('set_client_profile', { profileId }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'setup_project_bins',
  'Run the 1-Click Auto-Bin Builder. Accepts optional customBins array (defaults to the 6 standard EditFlow bins).',
  {
    customBins: z.array(z.string().min(1)).optional().describe('Optional custom bin names array.'),
    targetHost: targetHostSchema,
  },
  async ({ customBins, targetHost }) => {
    const res = await callBridge('setup_project_bins', { customBins }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'reload_host_engine',
  'Force CEP to reload the latest host ExtendScript file (premiere.jsx / aftereffects.jsx) without restarting Adobe.',
  { targetHost: targetHostSchema },
  async ({ targetHost }) => {
    const res = await callBridge('reload_host_engine', {}, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'razor_clip_at_times',
  'Split the target video track at one or more timestamps (in seconds) using Premiere Pro QE razor.',
  {
    times: z.array(z.number().min(0)).min(1).describe('Array of timestamps in seconds where cuts should be made.'),
    trackIndex: z.number().int().min(0).default(0).describe('Zero-based video track index (0 = V1).'),
    targetHost: targetHostSchema,
  },
  async ({ times, trackIndex, targetHost }) => {
    const res = await callBridge('razor_clip_at_times', { times, trackIndex }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'duplicate_range_to_start',
  'Duplicate a clip segment [startSec, endSec] and insert it at 00:00 as a Cold Open Hook, shifting downstream clips if shiftTimeline is true.',
  {
    trackIndex: z.number().int().min(0).default(0).describe('Zero-based video track index (0 = V1).'),
    startSec: z.number().min(0).describe('Start time of segment to copy (seconds).'),
    endSec: z.number().min(0.1).describe('End time of segment to copy (seconds).'),
    shiftTimeline: z.boolean().default(true).describe('Shift existing clips right to make room at 00:00.'),
    targetHost: targetHostSchema,
  },
  async ({ trackIndex, startSec, endSec, shiftTimeline, targetHost }) => {
    const res = await callBridge('duplicate_range_to_start', { trackIndex, startSec, endSec, shiftTimeline }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'apply_lumetri',
  'Apply Lumetri Color parameters (contrast, highlights, shadows, vignette, saturation) to the active clip.',
  {
    contrast: z.number().optional().describe('Contrast value (e.g. 10).'),
    highlights: z.number().optional().describe('Highlights value (e.g. -10).'),
    shadows: z.number().optional().describe('Shadows value.'),
    vignette: z.number().optional().describe('Vignette Amount (e.g. -1.2).'),
    saturation: z.number().optional().describe('Saturation value.'),
    targetHost: targetHostSchema,
  },
  async ({ contrast, highlights, shadows, vignette, saturation, targetHost }) => {
    const res = await callBridge('apply_lumetri', { contrast, highlights, shadows, vignette, saturation }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'add_timeline_marker',
  'Add a color-coded marker to the active Premiere Pro sequence timeline.',
  {
    timeSec: z.number().min(0).describe('Marker timestamp in seconds.'),
    name: z.string().min(1).describe('Marker title.'),
    comment: z.string().optional().describe('Optional comment / replacement note.'),
    colorIndex: z.number().int().min(0).max(7).default(0).describe('Premiere marker color index (0-7).'),
    durationSec: z.number().min(0).default(0).describe('Optional marker duration in seconds.'),
    targetHost: targetHostSchema,
  },
  async ({ timeSec, name, comment, colorIndex, durationSec, targetHost }) => {
    const res = await callBridge('add_timeline_marker', { timeSec, name, comment, colorIndex, durationSec }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'remove_silences',
  'Run local FFmpeg silence detection and remove silent gaps on the currently selected clip.',
  {
    thresholdDb: z.number().min(-60).max(-10).default(-35).describe('Noise threshold in dB (default -35).'),
    minDurationSec: z.number().min(0.1).max(5).default(0.4).describe('Minimum silence duration in seconds (default 0.4).'),
    paddingMs: z.number().min(0).max(500).default(60).describe('Padding around speech edges in ms (default 60).'),
    targetHost: targetHostSchema,
  },
  async ({ thresholdDb, minDurationSec, paddingMs, targetHost }) => {
    const res = await callBridge('remove_silences', { thresholdDb, minDurationSec, paddingMs }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'apply_j_l_cut',
  'Apply a 10-frame or 15-frame J-Cut (audio lead-in) or L-Cut (audio trail-out) on the selected clip/cut.',
  {
    type: z.enum(['j-cut', 'l-cut']).describe('Cut type: "j-cut" or "l-cut".'),
    frames: z.union([z.literal(10), z.literal(15)]).default(10).describe('Number of frames (10 or 15).'),
    targetHost: targetHostSchema,
  },
  async ({ type, frames, targetHost }) => {
    const res = await callBridge('apply_j_l_cut', { type, frames }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'apply_camera_motion',
  'Apply smooth Bezier camera motion preset (Punch-In Zoom, Slow Push-In, 3x3 UI Spotlight Zoom, or Directional Slide).',
  {
    preset: z.enum(['punch-in', 'slow-push-in', 'slow-pull-out', 'ui-spotlight', 'directional-slide']),
    zoomLevel: z.number().min(102).max(250).optional().describe('Target zoom percentage (e.g., 112, 120, 145).'),
    quadrant: z
      .enum([
        'top-left', 'top-center', 'top-right',
        'center-left', 'center', 'center-right',
        'bottom-left', 'bottom-center', 'bottom-right',
      ])
      .optional()
      .describe('Target quadrant for ui-spotlight.'),
    direction: z.enum(['left', 'right', 'up', 'down']).optional().describe('Slide direction for directional-slide.'),
    motionBlur: z.boolean().optional().describe('Enable motion blur for directional slides.'),
    targetHost: targetHostSchema,
  },
  async ({ preset, zoomLevel, quadrant, direction, motionBlur, targetHost }) => {
    const res = await callBridge(
      'apply_camera_motion',
      { preset, zoomLevel, quadrant, direction, motionBlur },
      targetHost
    );
    return formatToolResult(res);
  }
);

server.tool(
  'insert_mograph',
  'Insert or procedurally generate one of the 7 EditFlow Pro motion graphics templates using the active Client Profile.',
  {
    templateType: z.enum([
      'chapter-card',
      'lower-third-glass',
      'stat-counter',
      'scoreboard-comparison',
      'bullet-overlay',
      'callout-annotation',
      'kinetic-captions',
    ]),
    title: z.string().min(1).describe('Primary title or caption text.'),
    subtitle: z.string().optional().describe('Optional subtitle or stat label.'),
    value: z.string().optional().describe('Optional stat value (e.g., "+164%").'),
    items: z.array(z.string()).optional().describe('Optional bullet items for bullet-overlay.'),
    timestampSec: z.number().min(0).optional().describe('Optional timeline timestamp (seconds) to seek before inserting.'),
    targetHost: targetHostSchema,
  },
  async ({ templateType, title, subtitle, value, items, timestampSec, targetHost }) => {
    const res = await callBridge(
      'insert_mograph',
      { templateType, title, subtitle, value, items, timestampSec },
      targetHost
    );
    return formatToolResult(res);
  }
);

server.tool(
  'insert_sfx',
  'Drop synthesized royalty-free SFX WAV onto A2/A3 synced to playhead, markers, or cuts.',
  {
    category: z.enum(['whoosh', 'ui-click', 'pop', 'riser', 'impact', 'shutter', 'glitch', 'beep', 'stamp', 'tick']),
    target: z.enum(['playhead', 'markers', 'cuts']).default('playhead'),
    gainDb: z.number().min(-40).max(6).default(-10),
    track: z.enum(['A2', 'A3']).default('A2'),
    targetHost: targetHostSchema,
  },
  async ({ category, target, gainDb, track, targetHost }) => {
    const res = await callBridge('insert_sfx', { category, target, gainDb, track }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'apply_audio_mix',
  'Run 1-Click Audio Auto-Mix: polish dialogue on A1 (voice_polish), duck BGM on A4 (bgm_duck), level SFX on A2/A3 (sfx_level), or both.',
  {
    mode: z.enum(['voice_polish', 'bgm_duck', 'sfx_level', 'both']).default('both'),
    targetDb: z.number().min(-12).max(0).default(-4.5).describe('Target dialogue gain on A1 (dB).'),
    duckDb: z.number().min(-40).max(-6).default(-22).describe('Target background music gain on A4 (dB).'),
    sfxDb: z.number().min(-30).max(0).default(-10).describe('Target SFX gain on A2/A3 (dB).'),
    targetHost: targetHostSchema,
  },
  async ({ mode, targetDb, duckDb, sfxDb, targetHost }) => {
    const res = await callBridge('apply_audio_mix', { mode, targetDb, duckDb, sfxDb }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'apply_reframe',
  'Create or reframe the active sequence/composition to a target aspect ratio.',
  {
    aspectRatio: z.enum(['9:16', '1:1', '4:5', '16:9']),
    targetHost: targetHostSchema,
  },
  async ({ aspectRatio, targetHost }) => {
    const res = await callBridge('apply_reframe', { aspectRatio }, targetHost);
    return formatToolResult(res);
  }
);

server.tool(
  'execute_edit_plan',
  'Execute an array of timestamped EditFlow Pro actions sequentially so an AI agent can apply a full storyboard in one tool call.',
  {
    steps: z.array(
      z.object({
        timestampSec: z.number().min(0).optional().describe('Optional timeline timestamp to move the playhead to before running the action.'),
        action: z.string().min(1).describe('Bridge action name (e.g., "insert_mograph", "insert_sfx", "apply_camera_motion", "apply_j_l_cut").'),
        payload: z.record(z.unknown()).optional().describe('Action payload object.'),
      })
    ).min(1),
    targetHost: targetHostSchema,
  },
  async ({ steps, targetHost }) => {
    const res = await callBridge('execute_edit_plan', { steps }, targetHost);
    return formatToolResult(res);
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
