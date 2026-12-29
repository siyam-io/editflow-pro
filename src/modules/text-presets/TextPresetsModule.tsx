import React, { useState } from 'react';
import { Loader2, Zap } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import { ScrubNumber } from '@/components/ScrubNumber';
import type { ModuleProps } from '@/modules/types';
import type { TextPresetId } from '@/types/plugin';

interface PresetButton {
  id: TextPresetId;
  tooltip: string;
  renderIcon: () => React.ReactNode;
}

const PRESET_BUTTONS: PresetButton[] = [
  {
    id: 'one-by-one',
    tooltip: 'One-by-One Word Reveal',
    renderIcon: () => <span className="text-[10.5px] font-bold tracking-tighter">1-1</span>,
  },
  {
    id: 'bounce-vertical',
    tooltip: 'Vertical Bounce + Scale Pop',
    renderIcon: () => (
      <span className="flex flex-col items-center leading-none text-[8px]">
        <span>▲</span>
        <span className="-mt-[1px]">▼</span>
      </span>
    ),
  },
  {
    id: 'chars-up',
    tooltip: 'Characters Slide Up',
    renderIcon: () => (
      <span className="flex flex-col items-center leading-none font-bold">
        <span className="text-[10px]">C</span>
        <span className="text-[9px] -mt-[2px]">↑</span>
      </span>
    ),
  },
  {
    id: 'chars-left',
    tooltip: 'Characters Slide Left',
    renderIcon: () => (
      <span className="flex flex-col items-center leading-none font-bold">
        <span className="text-[10px]">C</span>
        <span className="text-[9px] -mt-[2px]">←</span>
      </span>
    ),
  },
  {
    id: 'flash',
    tooltip: 'Flash / Flicker Reveal',
    renderIcon: () => <Zap className="w-3.5 h-3.5 fill-current" />,
  },
  {
    id: 'words-up',
    tooltip: 'Words Slide Up',
    renderIcon: () => (
      <span className="flex flex-col items-center leading-none font-bold">
        <span className="text-[10px]">W</span>
        <span className="text-[9px] -mt-[2px]">↑</span>
      </span>
    ),
  },
  {
    id: 'words-left',
    tooltip: 'Words Slide Left',
    renderIcon: () => (
      <span className="flex flex-col items-center leading-none font-bold">
        <span className="text-[10px]">W</span>
        <span className="text-[9px] -mt-[2px]">←</span>
      </span>
    ),
  },
];

const SPEEDS = [
  { label: '0.4s', value: 0.4 },
  { label: '0.65s', value: 0.65 },
  { label: '1.0s', value: 1.0 },
];

export const TextPresetsModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [durationSec, setDurationSec] = useState(0.65);

  const handleApply = (id: TextPresetId) => {
    void runAction(`preset-${id}`, () =>
      hostBridge.applyTextPreset({
        presetId: id,
        durationSec,
      })
    );
  };

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[12px] font-semibold text-white tracking-tight">
          Text Preset Panel
        </h2>
        <div className="flex items-center gap-1">
          {SPEEDS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setDurationSec(s.value)}
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-colors ${
                durationSec === s.value
                  ? 'bg-[#1D8CE0] border-[#1D8CE0] text-white'
                  : 'bg-[#0F1115] border-white/[0.08] text-slate-400 hover:text-slate-200'
              }`}
            >
              {s.label}
            </button>
          ))}
          <ScrubNumber
            value={durationSec}
            step={0.05}
            min={0.1}
            max={5}
            unit="s"
            precision={2}
            onLiveChange={(v) => setDurationSec(v)}
            onCommit={(v) => setDurationSec(v)}
          />
        </div>
      </div>

      {/* Exact 7 compact icon preset buttons */}
      <div className="flex flex-wrap gap-2">
        {PRESET_BUTTONS.map((btn) => {
          const busy = busyAction === `preset-${btn.id}`;
          return (
            <button
              key={btn.id}
              type="button"
              disabled={busy}
              title={btn.tooltip}
              onClick={() => handleApply(btn.id)}
              className="w-10 h-10 rounded-lg bg-[#2A2D34] hover:bg-[#363A43] active:scale-95 border border-white/[0.08] hover:border-sky-400/60 text-slate-100 flex items-center justify-center transition-all disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : btn.renderIcon()}
            </button>
          );
        })}
      </div>

      <p className="text-[9.5px] text-slate-400 leading-tight">
        Select any text layer &amp; click a preset button. Hover for name.
      </p>
    </section>
  );
};
