import React from 'react';
import { Loader2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';

export const SrtCaptionsModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const isBusy = busyAction === 'import-srt';

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-semibold text-white tracking-tight">
          SRT Captions
        </h2>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
          SUB
        </span>
      </div>

      <button
        type="button"
        disabled={isBusy}
        onClick={() => void runAction('import-srt', () => hostBridge.importSrt())}
        className="w-full h-8 rounded-md bg-transparent hover:bg-white/[0.06] active:scale-[0.99] border border-white/[0.18] text-slate-100 text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
      >
        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Import SRT</span>
      </button>

      <p className="text-[9.5px] text-slate-400 leading-tight">
        Select an .srt file to generate timed text layers automatically.
      </p>
    </section>
  );
};
