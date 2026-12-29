import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { BounceExpression, BounceProperty } from '@/types/plugin';

export const BouncrModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [property, setProperty] = useState<BounceProperty>('scale');
  const [expression, setExpression] = useState<BounceExpression>('overshoot-plus');

  const isBusy = busyAction === 'bouncr';

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-black italic tracking-tight text-white">
          BOUNC<span className="text-amber-400 text-[9px] not-italic font-bold align-top ml-0.5">R 1.1</span>
        </h2>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
          EXPR
        </span>
      </div>

      {/* Property */}
      <div className="flex items-center justify-between gap-2">
        <select
          value={property}
          onChange={(e) => setProperty(e.target.value as BounceProperty)}
          className="flex-1 h-7 px-2 rounded-md bg-[#0F1115] border border-white/[0.12] text-[11px] text-slate-100 focus:outline-none focus:border-sky-500"
        >
          <option value="scale">Scale</option>
          <option value="position">Position</option>
          <option value="rotation">Rotation</option>
          <option value="opacity">Opacity</option>
          <option value="selected">Selected Properties</option>
        </select>
        <span className="text-[10.5px] text-slate-400 w-[68px] shrink-0">Property</span>
      </div>

      {/* Expression */}
      <div className="flex items-center justify-between gap-2">
        <select
          value={expression}
          onChange={(e) => setExpression(e.target.value as BounceExpression)}
          className="flex-1 h-7 px-2 rounded-md bg-[#0F1115] border border-white/[0.12] text-[11px] text-slate-100 focus:outline-none focus:border-sky-500"
        >
          <option value="overshoot-plus">Overshoot+</option>
          <option value="overshoot">Overshoot</option>
          <option value="bounce-back">Bounce Back</option>
          <option value="springy">Springy</option>
        </select>
        <span className="text-[10.5px] text-slate-400 w-[68px] shrink-0">Expression</span>
      </div>

      {/* Bounce It */}
      <button
        type="button"
        disabled={isBusy}
        onClick={() =>
          void runAction('bouncr', () => hostBridge.applyBouncr({ property, expression }))
        }
        className="w-full h-8 rounded-md bg-transparent hover:bg-white/[0.06] active:scale-[0.99] border border-white/[0.18] text-slate-100 text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
      >
        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Bounce It</span>
      </button>
    </section>
  );
};
