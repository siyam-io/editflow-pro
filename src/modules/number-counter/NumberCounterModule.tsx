import React, { useMemo, useState } from 'react';
import { Hash, Play } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { CounterDurationMode, CounterEasing } from '@/types/plugin';

function formatPreview(
  val: number,
  decimals: number,
  useCommas: boolean,
  prefix: string,
  suffix: string
): string {
  const fixed = Number.isFinite(val) ? val.toFixed(decimals) : '0';
  if (!useCommas) return `${prefix}${fixed}${suffix}`;
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${prefix}${parts.join('.')}${suffix}`;
}

export const NumberCounterModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [startValue, setStartValue] = useState(0);
  const [endValue, setEndValue] = useState(1000);
  const [durationMode, setDurationMode] = useState<CounterDurationMode>('custom');
  const [durationSec, setDurationSec] = useState(1.5);
  const [decimals, setDecimals] = useState(0);
  const [useCommas, setUseCommas] = useState(true);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [easing, setEasing] = useState<CounterEasing>('ease-out');

  const isBusy = busyAction === 'number-counter';

  const startLabel = useMemo(
    () => formatPreview(startValue, decimals, useCommas, prefix, suffix),
    [startValue, decimals, useCommas, prefix, suffix]
  );
  const endLabel = useMemo(
    () => formatPreview(endValue, decimals, useCommas, prefix, suffix),
    [endValue, decimals, useCommas, prefix, suffix]
  );

  const handleApply = () => {
    void runAction('number-counter', () =>
      hostBridge.applyNumberCounter({
        startValue: Number.isFinite(startValue) ? startValue : 0,
        endValue: Number.isFinite(endValue) ? endValue : 100,
        durationMode,
        durationSec: Math.max(0.1, Number.isFinite(durationSec) ? durationSec : 1.5),
        decimals,
        useCommas,
        prefix,
        suffix,
        easing,
      })
    );
  };

  return (
    <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
          <Hash className="w-3.5 h-3.5 text-emerald-400" />
          <span>Number Counter</span>
        </div>
        <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 truncate max-w-[155px]">
          {startLabel} → {endLabel}
        </span>
      </div>

      {/* Start / End Numbers */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-[10px] text-slate-400">
          <span>Start</span>
          <input
            type="number"
            value={startValue}
            onChange={(e) => setStartValue(parseFloat(e.target.value) || 0)}
            className="w-full h-7 px-2 rounded bg-[#0F1115] border border-white/[0.12] text-[11px] font-mono text-white focus:outline-none focus:border-emerald-500"
          />
        </label>
        <label className="space-y-1 text-[10px] text-slate-400">
          <span>End</span>
          <input
            type="number"
            value={endValue}
            onChange={(e) => setEndValue(parseFloat(e.target.value) || 0)}
            className="w-full h-7 px-2 rounded bg-[#0F1115] border border-white/[0.12] text-[11px] font-mono text-white focus:outline-none focus:border-emerald-500"
          />
        </label>
      </div>

      {/* Duration Mode */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setDurationMode('custom')}
            className={`h-7 rounded-md text-[10px] font-medium border transition-colors ${
              durationMode === 'custom'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-[#0F1115] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            Custom Seconds
          </button>
          <button
            type="button"
            onClick={() => setDurationMode('layer')}
            className={`h-7 rounded-md text-[10px] font-medium border transition-colors ${
              durationMode === 'layer'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-[#0F1115] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            Full Layer Duration
          </button>
        </div>

        {durationMode === 'custom' && (
          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
            <span>Duration (sec)</span>
            <input
              type="number"
              step={0.1}
              min={0.1}
              max={60}
              value={durationSec}
              onChange={(e) => setDurationSec(parseFloat(e.target.value) || 1)}
              className="w-20 h-6 px-2 rounded bg-[#0F1115] border border-white/[0.12] text-[10.5px] font-mono text-sky-300 text-right focus:outline-none focus:border-sky-500"
            />
          </div>
        )}
      </div>

      {/* Prefix / Suffix / Decimals */}
      <div className="grid grid-cols-3 gap-1.5">
        <label className="space-y-1 text-[9.5px] text-slate-400">
          <span>Prefix</span>
          <input
            type="text"
            placeholder="$"
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            className="w-full h-6 px-1.5 rounded bg-[#0F1115] border border-white/[0.1] text-[10.5px] font-mono text-white focus:outline-none focus:border-emerald-500"
          />
        </label>
        <label className="space-y-1 text-[9.5px] text-slate-400">
          <span>Suffix</span>
          <input
            type="text"
            placeholder="%"
            value={suffix}
            onChange={(e) => setSuffix(e.target.value)}
            className="w-full h-6 px-1.5 rounded bg-[#0F1115] border border-white/[0.1] text-[10.5px] font-mono text-white focus:outline-none focus:border-emerald-500"
          />
        </label>
        <label className="space-y-1 text-[9.5px] text-slate-400">
          <span>Decimals</span>
          <select
            value={decimals}
            onChange={(e) => setDecimals(Number(e.target.value))}
            className="w-full h-6 px-1 rounded bg-[#0F1115] border border-white/[0.1] text-[10.5px] font-mono text-white focus:outline-none focus:border-emerald-500"
          >
            <option value={0}>0</option>
            <option value={1}>1</option>
            <option value={2}>2</option>
          </select>
        </label>
      </div>

      {/* Easing & Comma Toggle */}
      <div className="flex items-center justify-between gap-2">
        <select
          value={easing}
          onChange={(e) => setEasing(e.target.value as CounterEasing)}
          className="flex-1 h-6 px-1.5 rounded bg-[#0F1115] border border-white/[0.1] text-[10px] text-slate-200 focus:outline-none focus:border-sky-500"
        >
          <option value="ease-out">Ease Out (Fast → Smooth)</option>
          <option value="ease-in-out">Ease In / Out</option>
          <option value="linear">Linear (Constant)</option>
        </select>

        <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer shrink-0 select-none">
          <input
            type="checkbox"
            checked={useCommas}
            onChange={(e) => setUseCommas(e.target.checked)}
            className="accent-emerald-500 rounded"
          />
          <span>1,000</span>
        </label>
      </div>

      <button
        type="button"
        disabled={isBusy}
        onClick={handleApply}
        className="w-full h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
      >
        <Play className="w-3 h-3 fill-current" />
        <span>{isBusy ? 'Applying...' : 'Apply Number Animation'}</span>
      </button>

      <p className="text-[9.5px] text-slate-500 leading-snug">
        Select a Text layer to animate it, or run with nothing selected to create a new centered Counter layer.
      </p>
    </section>
  );
};
