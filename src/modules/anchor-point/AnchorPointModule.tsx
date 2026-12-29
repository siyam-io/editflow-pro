import React, { useRef, useState } from 'react';
import { AlignCenterHorizontal, Crosshair, Loader2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { AnchorPreset } from '@/types/plugin';

const ANCHOR_POINTS: { id: AnchorPreset; label: string; x: number; y: number }[] = [
  { id: 'top-left', label: 'Top Left', x: 0, y: 0 },
  { id: 'top-center', label: 'Top Center', x: 0.5, y: 0 },
  { id: 'top-right', label: 'Top Right', x: 1, y: 0 },
  { id: 'center-left', label: 'Mid Left', x: 0, y: 0.5 },
  { id: 'center', label: 'Center', x: 0.5, y: 0.5 },
  { id: 'center-right', label: 'Mid Right', x: 1, y: 0.5 },
  { id: 'bottom-left', label: 'Bottom Left', x: 0, y: 1 },
  { id: 'bottom-center', label: 'Bottom Center', x: 0.5, y: 1 },
  { id: 'bottom-right', label: 'Bottom Right', x: 1, y: 1 },
];

export const AnchorPointModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [activePreset, setActivePreset] = useState<AnchorPreset | null>('center');
  const [exactMode, setExactMode] = useState(false);
  const [includeMasks, setIncludeMasks] = useState(false);
  const [spot, setSpot] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const padRef = useRef<HTMLDivElement | null>(null);

  const isBusy = busyAction === 'anchor-point';

  const applyPreset = (pt: { id: AnchorPreset; x: number; y: number }, centerInComp = false) => {
    setActivePreset(pt.id);
    setSpot({ x: pt.x, y: pt.y });
    void runAction('anchor-point', () =>
      hostBridge.setAnchorPoint({
        preset: pt.id,
        normX: pt.x,
        normY: pt.y,
        includeMasks,
        centerInComp,
      })
    );
  };

  const handleExactClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!padRef.current) return;
    const rect = padRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setActivePreset(null);
    setSpot({ x, y });
    void runAction('anchor-point', () =>
      hostBridge.setAnchorPoint({
        normX: x,
        normY: y,
        includeMasks,
      })
    );
  };

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {isBusy ? (
            <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin" />
          ) : (
            <Crosshair className="w-3.5 h-3.5 text-sky-400" />
          )}
          <h2 className="text-[12px] font-semibold text-white tracking-tight">
            Anchor Point
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setExactMode((v) => !v)}
          className={`px-2 py-0.5 rounded text-[9.5px] font-medium border transition-colors ${
            exactMode
              ? 'bg-[#1D8CE0] border-[#1D8CE0] text-white'
              : 'bg-[#0F1115] border-white/[0.1] text-slate-400 hover:text-slate-100'
          }`}
        >
          {exactMode ? 'Free Spot' : '9-Point'}
        </button>
      </div>

      {/* Interactive Layer Pad */}
      {exactMode ? (
        <div
          ref={padRef}
          onClick={handleExactClick}
          className="relative h-28 w-full rounded-lg bg-[#0F1115] border border-dashed border-sky-400/45 cursor-crosshair overflow-hidden select-none"
          title="Click anywhere to place anchor point"
        >
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/[0.08]" />
            <div className="absolute top-1/2 left-0 right-0 h-px bg-white/[0.08]" />
          </div>
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none transition-all duration-75"
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
          >
            <div className="w-5 h-5 rounded-full border-2 border-sky-400 bg-sky-500/25 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-white" />
            </div>
          </div>
          <span className="absolute bottom-1 right-1.5 text-[9px] font-mono text-sky-300/80 pointer-events-none">
            {Math.round(spot.x * 100)}%, {Math.round(spot.y * 100)}%
          </span>
        </div>
      ) : (
        <div className="relative rounded-lg bg-[#0F1115] border border-white/[0.08] p-2">
          <div className="absolute inset-4 rounded border border-dashed border-white/[0.09] pointer-events-none" />
          <div className="relative grid grid-cols-3 gap-y-2 place-items-center">
            {ANCHOR_POINTS.map((pt) => {
              const active = activePreset === pt.id;
              return (
                <button
                  key={pt.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => applyPreset(pt)}
                  title={`Anchor → ${pt.label}`}
                  className={`group w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                    active
                      ? 'bg-sky-500/25 ring-2 ring-sky-400'
                      : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <span
                    className={`rounded-full transition-all ${
                      active
                        ? 'w-2.5 h-2.5 bg-white'
                        : 'w-2 h-2 bg-slate-500 group-hover:bg-sky-300 group-hover:scale-125'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Middle Actions */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => applyPreset(ANCHOR_POINTS[4], false)}
          className="h-7 rounded-md bg-[#2A2D34] hover:bg-[#363A43] border border-white/[0.08] text-[10.5px] font-medium text-slate-100 flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
        >
          <Crosshair className="w-3 h-3 text-sky-400" />
          <span>Center Layer</span>
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => applyPreset(ANCHOR_POINTS[4], true)}
          className="h-7 rounded-md bg-[#2A2D34] hover:bg-[#363A43] border border-white/[0.08] text-[10.5px] font-medium text-slate-100 flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
        >
          <AlignCenterHorizontal className="w-3 h-3 text-emerald-400" />
          <span>Center in Comp</span>
        </button>
      </div>

      {/* Mask Bounds Toggle */}
      <label className="flex items-center gap-2 text-[10px] text-slate-400 cursor-pointer select-none hover:text-slate-200">
        <input
          type="checkbox"
          checked={includeMasks}
          onChange={(e) => setIncludeMasks(e.target.checked)}
          className="w-3.5 h-3.5 rounded accent-sky-500"
        />
        <span>Use mask bounds</span>
      </label>
    </section>
  );
};
