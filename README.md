# EditFlow Pro — Adobe CEP 12 Extension

Unified, commercial-grade Adobe CEP 12 extension for **Adobe Premiere Pro 2026** and **Adobe After Effects 2026**, built with React 18, TypeScript, Vite, Tailwind CSS (Adobe Spectrum Dark theme), and modular ExtendScript host engines.

---

## Quick Install on Any PC (Windows)

Because the compiled `dist/` bundle is included in this repository, you do **not** even need Node.js to install the plugin on another PC:

```powershell
git clone https://github.com/Ssiyam0123/editflow-pro.git
cd editflow-pro
.\install.ps1
```

Then restart **Adobe After Effects** and open:
`Window → Extensions → EditFlow Pro`

---

## Project Structure

```text
editflow-pro/
├── CSXS/
│   └── manifest.xml              # Unified CEP 12 manifest (PPRO + AEFT)
├── host/
│   ├── index.jsx                 # Host detector & dispatcher
│   ├── json2.jsx                 # ES3-safe JSON polyfill
│   ├── premiere.jsx              # Premiere Pro 2026 ExtendScript engine
│   └── aftereffects.jsx          # After Effects 2026 ExtendScript engine
├── profiles/
│   └── defaultProfiles.json      # 5 pre-loaded client style profiles
├── assets/
│   ├── sfx/                      # whoosh/, ui-click/, pop/, riser/, impact/
│   └── templates/                # .mogrt templates & optional overlays
├── src/
│   ├── bridge/
│   │   ├── CSInterface.ts        # Safe typed CEP bridge (UXP-ready seam)
│   │   ├── hostBridge.ts         # Auto-routes PPRO / AEFT / Mock Host
│   │   └── mockHost.ts           # Browser preview mock engine
│   ├── components/               # Spectrum Dark shell & primitives
│   ├── context/
│   │   └── ProfileContext.tsx    # Global client profile & action log store
│   ├── tabs/                     # 5 core tabs (Profiles, Camera, Mograph, SFX, Reframe)
│   └── types/
│       └── editflow.ts           # Shared TypeScript contracts
├── .debug                        # Remote Chrome DevTools ports (8092 / 8093)
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

---

## 1. Quick Preview (Mock Host Mode in Browser)

You can run and test the entire EditFlow Pro UI in a regular browser before installing it inside Adobe:

```bash
npm install
npm run dev
```

Open the local Vite URL (`http://localhost:5173`). The header badge shows **Mock Host**, and every button simulates realistic host responses and writes to the collapsible Action Log footer.

---

## 2. Build for Adobe Premiere Pro & After Effects

```bash
npm run build
```

This type-checks with `tsc --noEmit` and compiles the production panel into `dist/` (which `CSXS/manifest.xml` points to via `./dist/index.html`).

---

## 3. Enable Adobe `PlayerDebugMode`

Because unsigned CEP extensions require debug mode during development:

### Windows (PowerShell / Command Prompt)
```powershell
reg add HKCU\Software\Adobe\CSXS.12 /v PlayerDebugMode /t REG_SZ /d 1 /f
reg add HKCU\Software\Adobe\CSXS.11 /v PlayerDebugMode /t REG_SZ /d 1 /f
```

### macOS (Terminal)
```bash
defaults write com.adobe.CSXS.12 PlayerDebugMode 1
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
killall -u `whoami` cfprefsd
```

---

## 4. Install / Symlink into CEP Extensions Folder

### Windows
Create a symlink (run PowerShell as Administrator) or copy the entire folder to:
`C:\Users\<YOU>\AppData\Roaming\Adobe\CEP\extensions\editflow-pro`

```powershell
New-Item -ItemType SymbolicLink `
  -Path "$env:APPDATA\Adobe\CEP\extensions\editflow-pro" `
  -Target "D:\pg\video plugins"
```

### macOS
```bash
ln -s "/path/to/editflow-pro" "$HOME/Library/Application Support/Adobe/CEP/extensions/editflow-pro"
```

Restart **Premiere Pro 2026** or **After Effects 2026**, then open:
`Window → Extensions → EditFlow Pro`

---

## 5. Adding Custom `.wav` SFX & `.mogrt` Templates

### Sound Effects (`assets/sfx/`)
Drop `.wav` or `.mp3` files into the matching subfolders:
- `assets/sfx/whoosh/`
- `assets/sfx/ui-click/`
- `assets/sfx/pop/`
- `assets/sfx/riser/`
- `assets/sfx/impact/`

### Motion Graphics Templates (`assets/templates/`)
In **After Effects**, all 7 generators build editable procedural shape/text layers directly using the active Client Profile tokens (with full `Ctrl+Z` undo groups).

In **Premiere Pro**, place matching `.mogrt` files inside `assets/templates/`:
- `chapter-card.mogrt`
- `lower-third-glass.mogrt`
- `stat-counter.mogrt`
- `scoreboard-comparison.mogrt`
- `bullet-overlay.mogrt`
- `callout-annotation.mogrt`
- `kinetic-captions.mogrt`

---

## 6. Remote Debugging (CEF DevTools)

While the panel is open inside Adobe:
- **Premiere Pro:** `http://localhost:8092`
- **After Effects:** `http://localhost:8093`

---

## 7. UXP Portability Notes

All host calls are isolated behind `src/bridge/hostBridge.ts`. To port EditFlow Pro to Adobe UXP in the future, replace the `CSInterface.ts` adapter with a UXP API adapter while keeping the React UI, Profile Store, and TypeScript contracts unchanged.
