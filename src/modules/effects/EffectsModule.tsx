import React from 'react';
import { CircleDot, Contrast, Loader2, Sparkles } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { QuickEffectId } from '@/types/plugin';

/**
 * Scalable Effects List.
 * To add a new effect later:
 *   1. Add its id to `QuickEffectId` in `src/types/plugin.ts`
 *   2. Add 1 entry here
 *   3. Add 1 `else if` branch in `EF.applyQuickEffect` (`host/aftereffects.jsx`)
 */
const EFFECTS_LIST: {
  id: QuickEffectId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}[] = [
  {
    id: 'deep-glow',
    label: 'Deep Glow',
    desc: 'Plugin or 2x smooth native Glow',
    icon: Sparkles,
    accent: 'text-amber-400',
  },
  {
    id: 'cc-vignette',
    label: 'CC Vignette',
    desc: 'Soft dark edge framing',
    icon: CircleDot,
    accent: 'text-sky-400',
  },
  {
    id: 'black-and-white',
    label: 'Black & White',
    desc: 'Clean monochrome look',
    icon: Contrast,
    accent: 'text-slate-200',
  },
];

export const EffectsModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2">
      <div className="flex items-center justify-between pb-0.5">
        <h2 className="text-[12px] font-semibold text-white tracking-tight">
          Effects
        </h2>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
          FX
        </span>
      </div>

      <div className="space-y-1.5">
        {EFFECTS_LIST.map((fx) => {
          const Icon = fx.icon;
          const busy = busyAction === `fx-${fx.id}`;
          return (
            <button
              key={fx.id}
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(`fx-${fx.id}`, () =>
                  hostBridge.applyQuickEffect({ effectId: fx.id })
                )
              }
              className="w-full px-2.5 py-2 rounded-md bg-transparent hover:bg-white/[0.06] active:scale-[0.99] border border-white/[0.15] hover:border-sky-400/60 flex items-center gap-2.5 text-left transition-all disabled:opacity-50"
            >
              <span className="w-6 h-6 rounded-md bg-white/[0.06] flex items-center justify-center shrink-0">
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                ) : (
                  <Icon className={`w-3.5 h-3.5 ${fx.accent}`} />
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-medium text-slate-100 leading-tight">
                  {fx.label}
                </span>
                <span className="block text-[9.5px] text-slate-400 leading-tight truncate mt-0.5">
                  {fx.desc}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
