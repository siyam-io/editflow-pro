import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { LayerOrderMode, TextExplodeMode } from '@/types/plugin';

export const TextExploderModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [splitInto, setSplitInto] = useState<TextExplodeMode>('words');
  const [deleteOriginal, setDeleteOriginal] = useState(true);
  const [rtlText, setRtlText] = useState(false);
  const [layerOrder, setLayerOrder] = useState<LayerOrderMode>('bottom-to-top');

  const isBusy = busyAction === 'text-exploder';

  const handleApply = () => {
    void runAction('text-exploder', () =>
      hostBridge.explodeText({
        splitInto,
        deleteOriginal,
        rtlText,
        layerOrder,
      })
    );
  };

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-semibold text-white tracking-tight">
          TextExploder
        </h2>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
          TEXT
        </span>
      </div>

      {/* Split into */}
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] text-slate-300 shrink-0">Split into</label>
        <select
          value={splitInto}
          onChange={(e) => setSplitInto(e.target.value as TextExplodeMode)}
          className="flex-1 max-w-[170px] h-7 px-2 rounded-md bg-[#0F1115] border border-white/[0.12] text-[11px] text-slate-100 focus:outline-none focus:border-sky-500"
        >
          <option value="words">Words</option>
          <option value="lines">Lines</option>
          <option value="characters">Characters</option>
        </select>
      </div>

      {/* Checkboxes */}
      <div className="space-y-1.5 pt-0.5">
        <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={deleteOriginal}
            onChange={(e) => setDeleteOriginal(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-sky-500"
          />
          <span>Delete original</span>
        </label>

        <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rtlText}
            onChange={(e) => setRtlText(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-sky-500"
          />
          <span>RTL text</span>
        </label>
      </div>

      {/* Layer Order */}
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] text-slate-300 shrink-0">Layer Order</label>
        <select
          value={layerOrder}
          onChange={(e) => setLayerOrder(e.target.value as LayerOrderMode)}
          className="flex-1 max-w-[170px] h-7 px-2 rounded-md bg-[#0F1115] border border-white/[0.12] text-[11px] text-slate-100 focus:outline-none focus:border-sky-500"
        >
          <option value="bottom-to-top">Bottom to Top</option>
          <option value="top-to-bottom">Top to Bottom</option>
        </select>
      </div>

      {/* Apply Button */}
      <button
        type="button"
        disabled={isBusy}
        onClick={handleApply}
        className="w-full h-8 rounded-md bg-[#1D8CE0] hover:bg-[#177AC7] active:scale-[0.99] text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
      >
        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Apply</span>
      </button>
    </section>
  );
};
