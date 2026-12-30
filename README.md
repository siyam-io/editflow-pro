# EditFlow Pro — Modular Adobe After Effects CEP 12 Extension

![CEP 12](https://img.shields.io/badge/Adobe%20CEP-12-31A8FF?logo=adobe&logoColor=white)
![After Effects](https://img.shields.io/badge/After%20Effects-2022%E2%80%932026%2B-9999FF?logo=adobeaftereffects&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)

A fast, plug-and-play **Adobe After Effects** workflow extension designed for clean motion-graphics and short-form video editing. Built with a scalable modular React/TypeScript UI, a pure ES3 ExtendScript engine (`host/aftereffects.jsx`), real-time Layer Inspector editing, and shared After Effects-style hot-text scrubbers (`ScrubNumber`) across every numeric control.

---

## Features at a Glance (13 Modules)

| Tab | Module | What It Does |
| --- | --- | --- |
| **Exploder** | `TextExploder` | Splits a text layer into **Words**, **Lines**, or **Characters** with exact `LEFT_JUSTIFY` spacing preservation, RTL support, and customizable layer order. |
| **Presets** | `Text Preset Panel` | 7 one-click Presetify-style text animation presets (`1-1`, `▲▼`, `C↑`, `C←`, `⚡`, `W↑`, `W←`) with adjustable duration (`0.1s`–`5.0s`). |
| **Gradient** | `Text Gradient` | 2/3-color text gradient studio with live CSS preview, **8 one-click presets** (including `Green/White` & `Mint Pay`), direction picker, Edge Bevel, Drop Shadow, and a **`Glow %` slider (`0–200%`)** that scales both glow core and soft radius proportionally. |
| **Counter** | `Number Counter` | Animated number counter (`Start → End`) using an `EF_Counter` Slider Control + ES3-safe Source Text expression. Supports **Custom Seconds** or **Full Layer Duration**, `Prefix` / `Suffix` (`$`, `%`, `K`), decimals (`0–2`), `1,000` comma formatting, and `Ease Out` / `Ease In/Out` / `Linear` curves. |
| **Bounce** | `BOUNCr 1.1` | Applies inertial bounce / overshoot expressions (`overshoot-plus`, `overshoot`, `bounce-back`, `springy`) to Scale, Position, Rotation, Opacity, or any selected property — with midpoint velocity fallback so `F9` Easy Ease keyframes still bounce cleanly. |
| **Anchor** | `Anchor Point` | 9-point anchor grid, custom free spot, Center Layer, Center in Comp, and optional mask-bounds calculation with automatic position compensation. |
| **Layers** | `Layer Tools` | One-click `Create Null` (with auto-parenting), `Adjustment Layer`, `Camera`, `Solid`, `Organize Files`, and `Trim to Layer Below`. |
| **Shapes** | `Quick Shapes` | Instant preset shape layers: `Pill`, `Rect`, `Circle`, `Glow Circle`, `Ring`, `Line`, and `Triangle` with color picker and quick swatches. |
| **Effects** | `Effects` | One-click `Deep Glow` (uses native plugin if installed, or stacks 2× smooth native Glows as fallback), `CC Vignette`, and `Black & White`. |
| **Taper** | `Taper Control` | Adjusts Shape Layer stroke `Start Length` and `End Length` taper (`0–100%`) recursively across nested groups. |
| **SRT** | `SRT Captions` | Imports `.srt` subtitle files directly onto the active composition timeline as centered, timed text layers. |
| **Inspector**\* | `Layer Inspector` | Premiere Pro-style live dashboard for the selected layer. **Updates After Effects in real time** (throttled `55ms` live push + trailing commit) while scrubbing or typing: Position X/Y, Scale, Rotation, Opacity, Text content/color/size/tracking, Shape Fill & Stroke color/opacity/width, expandable Effects parameters, Text Animators, and Mask Invert toggles. Safely updates keyframed properties using `setValueAtTime`. |
| **Graph**\* | `Layer Graph` | Interactive SVG node flowchart visualizing **Parent** (blue), **Track Matte** (green), and **Expression** (amber) relationships across your composition. Click any node to select it in AE. |

*\*`Inspector` and `Graph` are dedicated navigation tabs (`hideInAll: true`) so the main `All` view stays compact.*

### Shared AE-Style Hot-Text Dialer (`ScrubNumber`)

Every numeric input across the extension uses the shared [`ScrubNumber`](src/components/ScrubNumber.tsx) component:
- **Left-drag OR Right-drag** horizontally to scrub values smoothly.
- **`Shift` + drag** = `10×` faster | **`Alt` + drag** = `0.1×` precision.
- **Single click** = type an exact number (`Enter` to apply, `Esc` to cancel).

---

## Quick Install on Any PC (Windows)

Because the production `dist/` bundle is committed to this repository, **Node.js is not required** to install EditFlow Pro on another machine:

```powershell
git clone https://github.com/siyam-io/editflow-pro.git
cd editflow-pro
.\install.ps1
```

What `install.ps1` does:
1. Enables `PlayerDebugMode` in the Windows Registry for `CSXS.11` & `CSXS.12`.
2. Copies the extension to `%APPDATA%\Adobe\CEP\extensions\editflow-pro`.

Restart **Adobe After Effects** and open:
**`Window → Extensions → EditFlow Pro`**

### macOS (Manual Install)

```bash
git clone https://github.com/siyam-io/editflow-pro.git
defaults write com.adobe.CSXS.12 PlayerDebugMode 1
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
killall -u `whoami` cfprefsd
ln -s "$(pwd)/editflow-pro" "$HOME/Library/Application Support/Adobe/CEP/extensions/editflow-pro"
```

---

## How to Use

1. Open a composition in **After Effects**.
2. Open **`Window → Extensions → EditFlow Pro`**.
3. Use the top filter pills (**`All`**, **`Exploder`**, **`Presets`**, **`Gradient`**, **`Counter`**, **`Bounce`**, **`Anchor`**, **`Layers`**, **`Shapes`**, **`Effects`**, **`Taper`**, **`SRT`**, **`Inspector`**, **`Graph`**) to focus on any tool.
4. Select one or more layers in the timeline and click the desired action. Every mutating action runs inside an **automatic undo group** (`Ctrl + Z` reverts cleanly).
5. Check the compact status bar at the bottom for instant feedback or error messages.

---

## Architecture

```mermaid
flowchart LR
    UI["React 18 UI<br/>(src/modules/*)"] --> SC["Shared Primitives<br/>(ScrubNumber.tsx)"]
    UI --> REG["Module Registry<br/>(src/modules/registry.ts)"]
    UI --> HB["Host Bridge<br/>(src/bridge/hostBridge.ts)"]
    HB -->|CEP Runtime| CSI["CSInterface.ts<br/>evalExtendScript"]
    HB -->|Browser Preview| MOCK["mockHost.ts"]
    CSI --> JSX["ExtendScript Engine<br/>(host/aftereffects.jsx)"]
    JSX --> AE["Adobe After Effects<br/>(Active Comp & Layers)"]
```

### Project Structure

```text
editflow-pro/
├── CSXS/
│   └── manifest.xml                     # Unified CEP 12 manifest (AEFT + PPRO)
├── dist/                                # Pre-built production bundle (ready for direct install)
├── host/
│   ├── index.jsx                        # Host entry point
│   ├── json2.jsx                        # ES3-safe JSON polyfill
│   ├── aftereffects.jsx                 # After Effects ExtendScript engine (all EditFlow.* actions)
│   └── premiere.jsx                     # Premiere Pro ExtendScript hook
├── src/
│   ├── App.tsx                          # Panel shell, module filter bar & status footer
│   ├── bridge/
│   │   ├── CSInterface.ts               # Safe typed CEP bridge wrapper
│   │   ├── hostBridge.ts                # Auto-routes AEFT / PPRO / Mock Host
│   │   └── mockHost.ts                  # Browser preview mock engine
│   ├── components/
│   │   └── ScrubNumber.tsx              # Reusable AE-style hot-text numeric scrubber
│   ├── modules/
│   │   ├── registry.ts                  # Central plug-and-play module registry
│   │   ├── types.ts                     # ModuleProps & PluginModule contract
│   │   ├── text-exploder/               # Split text into words/lines/chars
│   │   ├── text-presets/                # 7 Presetify-style text animators
│   │   ├── text-gradient/               # 2/3-color gradient + Glow % studio
│   │   ├── number-counter/              # Slider + expression number counter
│   │   ├── bouncr/                      # Overshoot / bounce expressions
│   │   ├── anchor-point/                # 9-point & custom anchor tool
│   │   ├── layer-tools/                 # Null, Adjustment, Camera, Solid, Organize, Trim
│   │   ├── shapes/                      # Instant shape presets
│   │   ├── effects/                     # Deep Glow, CC Vignette, B&W
│   │   ├── taper-control/               # Stroke taper start/end control
│   │   ├── srt-captions/                # SRT subtitle importer
│   │   ├── inspector/                   # Live real-time Layer Inspector dashboard
│   │   └── layer-graph/                 # Interactive Parent/Matte/Expr SVG graph
│   └── types/
│       └── plugin.ts                    # Shared TypeScript interfaces
├── assets/
│   ├── icons/                           # Extension panel icons
│   ├── presets/                         # Optional .ffx presets
│   ├── sfx/                             # Optional SFX library
│   └── templates/                       # Optional overlays & templates
├── install.ps1                          # One-click Windows installer
├── .debug                               # Remote CEF DevTools ports
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

---

## Extending with a New Module (3 Steps)

EditFlow Pro is designed to stay clean and scalable:

1. **Create the React component** in `src/modules/<feature-id>/<Feature>Module.tsx` using `ModuleProps` and `ScrubNumber` for any numeric input.
2. **Register it** in [`src/modules/registry.ts`](src/modules/registry.ts) (and add its TypeScript params to `src/types/plugin.ts`, `hostBridge.ts`, and `mockHost.ts`).
3. **Implement the ES3 handler** `EF.<actionName>` in [`host/aftereffects.jsx`](host/aftereffects.jsx) wrapped inside `app.beginUndoGroup(...)` / `app.endUndoGroup()`.

The top navigation bar and module workspace automatically pick up the new module.

---

## Local Development

```bash
npm install
npm run dev      # Preview UI in browser using Mock Host (DEMO badge)
npm run build    # Type-check (tsc --noEmit) & build production dist/
```

### Remote Debugging (CEF DevTools)

When the panel is open inside Adobe:
- **After Effects:** `http://localhost:8093`
- **Premiere Pro:** `http://localhost:8092`

---

## Tags

`adobe-after-effects` `cep-extension` `cep-12` `extendscript` `motion-graphics` `video-editing` `after-effects-plugin` `react` `typescript` `vite` `tailwindcss`
