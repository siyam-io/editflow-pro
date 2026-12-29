import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';

export const TaperControlModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [startLength, setStartLength] = useState(0);
  const [endLength, setEndLength] = useState(0);

  const isBusy = busyAction === 'taper';

  const apply = (s: number, e: number) => {
    void runAction('taper', () => hostBridge.applyTaper({ startLength: s, endLength: e }));
  };

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-semibold text-white tracking-tight">
          Taper Control
        </h2>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
          STROKE
        </span>
      </div>

      {/* Start Length */}
      <div className="flex items-center gap-2">
        <span className="text-[10.5px] text-slate-300 w-[72px] shrink-0">Start Length:</span>
        <input
          type="range"
          min={0}
          max={100}
          value={startLength}
          onChange={(e) => setStartLength(Number(e.target.value))}
          className="flex-1 accent-sky-500 h-1 bg-white/15 rounded cursor-pointer"
        />
        <input
          type="number"
          min={0}
          max={100}
          value={startLength}
          onChange={(e) => setStartLength(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
          className="w-11 h-6 px-1.5 rounded bg-[#0F1115] border border-white/[0.12] text-[10.5px] text-center font-mono text-slate-100 focus:outline-none focus:border-sky-500"
        />
      </div>

      {/* End Length */}
      <div className="flex items-center gap-2">
        <span className="text-[10.5px] text-slate-300 w-[72px] shrink-0">End Length:</span>
        <input
          type="range"
          min={0}
          max={100}
          value={endLength}
          onChange={(e) => setEndLength(Number(e.target.value))}
          className="flex-1 accent-sky-500 h-1 bg-white/15 rounded cursor-pointer"
        />
        <input
          type="number"
          min={0}
          max={100}
          value={endLength}
          onChange={(e) => setEndLength(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
          className="w-11 h-6 px-1.5 rounded bg-[#0F1115] border border-white/[0.12] text-[10.5px] text-center font-mono text-slate-100 focus:outline-none focus:border-sky-500"
        />
      </div>

      <button
        type="button"
        disabled={isBusy}
        onClick={() => apply(startLength, endLength)}
        className="w-full h-7 rounded-md bg-transparent hover:bg-white/[0.06] border border-white/[0.18] text-slate-100 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
      >
        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Apply Taper</span>
      </button>
    </section>
  );
};
