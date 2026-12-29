# EditFlow Pro — Standalone MCP Server

Connects any MCP-compatible AI agent (**Antigravity**, **Claude Desktop**, etc.) directly to **EditFlow Pro** running inside **Adobe Premiere Pro 2026** and **Adobe After Effects 2026** over the local loopback HTTP bridge (`http://127.0.0.1:4848`, fallback `:4849`).

## 1. Prerequisites
1. Install dependencies inside `mcp-server/`:
   ```bash
   cd "d:\pg\video plugins\mcp-server"
   npm install
   ```
2. Open **Adobe Premiere Pro 2026** or **Adobe After Effects 2026**.
3. Open **Window → Extensions → EditFlow Pro**.
4. Confirm the green status pill in the EditFlow Pro header shows `MCP :4848` (or `MCP :4849` if a second Adobe app is already using `4848`).

## 2. MCP Client Configuration

Paste this block into your **Antigravity** or **Claude Desktop** (`claude_desktop_config.json`) MCP config:

```json
{
  "mcpServers": {
    "editflow-pro": {
      "command": "node",
      "args": ["d:\\pg\\video plugins\\mcp-server\\index.mjs"]
    }
  }
}
```

## 3. Available Tools

### Read Tools (Agent's Eyes)
- `get_host_status` — Checks connected Adobe host(s), port, and active client profile.
- `get_timeline_state` — Reads active sequence/comp, resolution, fps, duration, playhead, markers, clips (`V1`/`V2`/`A1`), or AE layers.
- `list_client_profiles` — Lists all brand profiles from `profiles/defaultProfiles.json`.

### Action Tools (Agent's Hands)
- `set_client_profile` — Switches active brand profile (`profileId`).
- `setup_project_bins` — Runs 1-Click Auto-Bin Builder.
- `remove_silences` — Runs local FFmpeg silence detection & removal (`thresholdDb`, `minDurationSec`, `paddingMs`).
- `apply_j_l_cut` — Applies 10f/15f J-Cut or L-Cut (`type`, `frames`).
- `apply_camera_motion` — Applies Punch-In Zoom, Slow Push-In/Pull-Out, 3×3 UI Spotlight Zoom, or Directional Slide.
- `insert_mograph` — Inserts/generates any of the 7 Mograph templates at playhead or `timestampSec`.
- `insert_sfx` — Drops synthesized `.wav` SFX (`whoosh`, `ui-click`, `pop`, `riser`, `impact`) onto `A2`/`A3`.
- `apply_audio_mix` — Runs `voice_polish` (`A1`), `bgm_duck` (`A4`), or `both`.
- `apply_reframe` — Creates/reframes sequence or comp to `9:16`, `1:1`, `4:5`, or `16:9`.
- `execute_edit_plan` — Executes an ordered array of timestamped actions (`[{ timestampSec, action, payload }]`) in one call.
