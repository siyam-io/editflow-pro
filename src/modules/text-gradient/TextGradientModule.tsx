import React, { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import { ScrubNumber } from '@/components/ScrubNumber';
import type { ModuleProps } from '@/modules/types';
import type { GradientDirection } from '@/types/plugin';

interface GradientPreset {
  id: string;
  name: string;
  c1: string;
  c2: string;
  c3: string;
  three: boolean;
}

const GRADIENT_PRESETS: GradientPreset[] = [
  { id: 'alpha-gw', name: 'Green/White', c1: '#FFFFFF', c2: '#4ADE80', c3: '#15803D', three: true },
  { id: 'mint-pay', name: 'Mint Pay', c1: '#6EE7B7', c2: '#22C55E', c3: '#15803D', three: true },
  { id: 'crimson', name: 'Crimson', c1: '#FCA5A5', c2: '#EF4444', c3: '#991B1B', three: true },
  { id: 'gold', name: 'Gold Rush', c1: '#FEF08A', c2: '#F59E0B', c3: '#B45309', three: true },
  { id: 'silver', name: 'Ice Silver', c1: '#FFFFFF', c2: '#CBD5E1', c3: '#475569', three: true },
  { id: 'cyan', name: 'Cyber Cyan', c1: '#A5F3FC', c2: '#06B6D4', c3: '#1D4ED8', three: true },
  { id: 'violet', name: 'Violet', c1: '#E9D5FF', c2: '#A855F7', c3: '#6B21A8', three: true },
  { id: 'fire', name: 'Sunset', c1: '#FDE047', c2: '#F97316', c3: '#DC2626', three: true },
];

const DIRECTIONS: { id: GradientDirection; label: string }[] = [
  { id: 'top-bottom', label: 'Top↓' },
  { id: 'left-right', label: 'Left→' },
  { id: 'diagonal', label: 'Diag↘' },
  { id: 'radial', label: 'Radial' },
];

export const TextGradientModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [color1, setColor1] = useState('#6EE7B7');
  const [color2, setColor2] = useState('#22C55E');
  const [color3, setColor3] = useState('#15803D');
  const [useThreeColors, setUseThreeColors] = useState(true);
  const [direction, setDirection] = useState<GradientDirection>('top-bottom');
  const [crispEdge, setCrispEdge] = useState(true);
  const [softGlow, setSoftGlow] = useState(true);
  const [glowPercent, setGlowPercent] = useState(100);
  const [dropShadow, setDropShadow] = useState(true);

  const isBusy = busyAction === 'text-gradient';

  const cssGradient = (() => {
    const stops = useThreeColors ? `${color1}, ${color2}, ${color3}` : `${color1}, ${color2}`;
    if (direction === 'left-right') return `linear-gradient(90deg, ${stops})`;
    if (direction === 'diagonal') return `linear-gradient(135deg, ${stops})`;
    if (direction === 'radial') return `radial-gradient(circle, ${stops})`;
    return `linear-gradient(180deg, ${stops})`;
  })();

  const applyGradient = (overrides?: Partial<{ color1: string; color2: string; color3: string; useThreeColors: boolean }>) => {
    void runAction('text-gradient', () =>
      hostBridge.applyTextGradient({
        color1: overrides?.color1 ?? color1,
        color2: overrides?.color2 ?? color2,
        color3: overrides?.color3 ?? color3,
        useThreeColors: overrides?.useThreeColors ?? useThreeColors,
        direction,
        crispEdge,
        softGlow: softGlow && glowPercent > 0,
        glowPercent,
        dropShadow,
      })
    );
  };

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          <h2 className="text-[12px] font-semibold text-white tracking-tight">
            Text Gradient
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setUseThreeColors((v) => !v)}
          className={`px-2 py-0.5 rounded text-[9px] font-mono border transition-colors ${
            useThreeColors
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-[#0F1115] border-white/[0.1] text-slate-400'
          }`}
        >
          {useThreeColors ? '3 Colors' : '2 Colors'}
        </button>
      </div>

      {/* Live Preview Banner */}
      <div className="rounded-lg bg-[#0A0C10] border border-white/[0.08] py-3 px-2 flex items-center justify-center overflow-hidden">
        <span
          className="text-[20px] font-black tracking-tight select-none"
          style={{
            backgroundImage: cssGradient,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter:
              softGlow && glowPercent > 0
                ? `drop-shadow(0 0 ${Math.round(8 * (glowPercent / 100))}px ${color2}${Math.min(
                    255,
                    Math.round(128 * (glowPercent / 100))
                  )
                    .toString(16)
                    .padStart(2, '0')})`
                : undefined,
          }}
        >
          PAYS YOU
        </span>
      </div>

      {/* 8 One-Click Presets */}
      <div className="grid grid-cols-4 gap-1.5">
        {GRADIENT_PRESETS.map((preset) => {
          const swatchBg = `linear-gradient(135deg, ${preset.c1}, ${preset.c2}, ${preset.c3})`;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={isBusy}
              title={`Apply ${preset.name}`}
              onClick={() => {
                setColor1(preset.c1);
                setColor2(preset.c2);
                setColor3(preset.c3);
                setUseThreeColors(preset.three);
                applyGradient({
                  color1: preset.c1,
                  color2: preset.c2,
                  color3: preset.c3,
                  useThreeColors: preset.three,
                });
              }}
              className="group rounded-md p-1 bg-[#0F1115] border border-white/[0.08] hover:border-white/40 transition-all flex flex-col items-center gap-1 disabled:opacity-50"
            >
              <span
                className="w-full h-4 rounded-[3px]"
                style={{ background: swatchBg }}
              />
              <span className="text-[8px] text-slate-300 group-hover:text-white truncate max-w-full leading-none">
                {preset.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom Color Pickers */}
      <div className={`grid gap-1.5 ${useThreeColors ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <label className="flex flex-col items-center gap-0.5 text-[9px] text-slate-400">
          <input
            type="color"
            value={color1}
            onChange={(e) => setColor1(e.target.value)}
            className="w-full h-6 rounded bg-transparent border border-white/[0.15] cursor-pointer p-0"
          />
          <span>Start</span>
        </label>
        <label className="flex flex-col items-center gap-0.5 text-[9px] text-slate-400">
          <input
            type="color"
            value={color2}
            onChange={(e) => setColor2(e.target.value)}
            className="w-full h-6 rounded bg-transparent border border-white/[0.15] cursor-pointer p-0"
          />
          <span>{useThreeColors ? 'Middle' : 'End'}</span>
        </label>
        {useThreeColors && (
          <label className="flex flex-col items-center gap-0.5 text-[9px] text-slate-400">
            <input
              type="color"
              value={color3}
              onChange={(e) => setColor3(e.target.value)}
              className="w-full h-6 rounded bg-transparent border border-white/[0.15] cursor-pointer p-0"
            />
            <span>End</span>
          </label>
        )}
      </div>

      {/* Direction Picker */}
      <div className="grid grid-cols-4 gap-1">
        {DIRECTIONS.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDirection(d.id)}
            className={`h-6 rounded text-[9.5px] font-medium border transition-colors ${
              direction === d.id
                ? 'bg-[#1D8CE0] border-[#1D8CE0] text-white'
                : 'bg-[#0F1115] border-white/[0.08] text-slate-400 hover:text-slate-100'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Finishing Toggles */}
      <div className="flex items-center justify-between text-[9.5px] text-slate-300 pt-0.5">
        <label className="flex items-center gap-1 cursor-pointer select-none">
          <input type="checkbox" checked={crispEdge} onChange={(e) => setCrispEdge(e.target.checked)} className="w-3 h-3 accent-sky-500" />
          <span>Edge</span>
        </label>
        <label className="flex items-center gap-1 cursor-pointer select-none">
          <input type="checkbox" checked={softGlow} onChange={(e) => setSoftGlow(e.target.checked)} className="w-3 h-3 accent-sky-500" />
          <span>Glow</span>
        </label>
        <label className="flex items-center gap-1 cursor-pointer select-none">
          <input type="checkbox" checked={dropShadow} onChange={(e) => setDropShadow(e.target.checked)} className="w-3 h-3 accent-sky-500" />
          <span>Shadow</span>
        </label>
      </div>

      {/* Glow Percentage Slider */}
      {softGlow && (
        <div className="flex items-center gap-2 text-[9.5px] text-slate-400">
          <span className="shrink-0 w-10">Glow %</span>
          <input
            type="range"
            min={0}
            max={200}
            step={5}
            value={glowPercent}
            onChange={(e) => setGlowPercent(Number(e.target.value))}
            className="flex-1 h-1 accent-emerald-500 bg-white/15 rounded cursor-pointer"
          />
          <ScrubNumber
            value={glowPercent}
            step={2}
            min={0}
            max={200}
            unit="%"
            precision={0}
            onLiveChange={(v) => setGlowPercent(v)}
            onCommit={(v) => setGlowPercent(v)}
          />
        </div>
      )}

      {/* Apply Button */}
      <button
        type="button"
        disabled={isBusy}
        onClick={() => applyGradient()}
        className="w-full h-8 rounded-md bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
      >
        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Apply Gradient to Text</span>
      </button>
    </section>
  );
};
