import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';

export const LayerToolsModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [parentSelected, setParentSelected] = useState(true);
  const [solidColor, setSolidColor] = useState('#000000');

  const btnClass =
    'w-full h-8 rounded-md bg-transparent hover:bg-white/[0.06] active:scale-[0.99] border border-white/[0.18] text-slate-100 text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition-all disabled:opacity-60';

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2">
      <div className="flex items-center justify-between pb-0.5">
        <h2 className="text-[12px] font-semibold text-white tracking-tight">
          Layer Tools
        </h2>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
          LAYER
        </span>
      </div>

      {/* 1. Create Null */}
      <button
        type="button"
        disabled={busyAction === 'create-null'}
        onClick={() => void runAction('create-null', () => hostBridge.createNull(parentSelected))}
        className="w-full h-8 rounded-md bg-[#1D8CE0] hover:bg-[#177AC7] active:scale-[0.99] text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
      >
        {busyAction === 'create-null' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Create Null</span>
      </button>

      {/* 2. Create Adjustment Layer */}
      <button
        type="button"
        disabled={busyAction === 'create-adj'}
        onClick={() => void runAction('create-adj', () => hostBridge.createAdjustmentLayer())}
        className={btnClass}
      >
        {busyAction === 'create-adj' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Create Adjustment Layer</span>
      </button>

      {/* 3. Create Camera */}
      <button
        type="button"
        disabled={busyAction === 'create-cam'}
        onClick={() => void runAction('create-cam', () => hostBridge.createCamera())}
        className={btnClass}
      >
        {busyAction === 'create-cam' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Create Camera</span>
      </button>

      {/* 4. Create Solid (with compact color picker) */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busyAction === 'create-solid'}
          onClick={() => void runAction('create-solid', () => hostBridge.createSolid(solidColor))}
          className={btnClass}
        >
          {busyAction === 'create-solid' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Create Solid</span>
        </button>
        <input
          type="color"
          value={solidColor}
          onChange={(e) => setSolidColor(e.target.value)}
          title="Pick Solid color"
          className="w-8 h-8 rounded-md bg-transparent border border-white/[0.18] cursor-pointer shrink-0 p-0.5"
        />
      </div>

      {/* 5. Organize Files */}
      <button
        type="button"
        disabled={busyAction === 'organize-files'}
        onClick={() => void runAction('organize-files', () => hostBridge.organizeFiles())}
        className={btnClass}
      >
        {busyAction === 'organize-files' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Organize Files</span>
      </button>

      {/* 6. Trim to Layer Below */}
      <button
        type="button"
        disabled={busyAction === 'trim-below'}
        onClick={() => void runAction('trim-below', () => hostBridge.trimToLayerBelow())}
        className={btnClass}
      >
        {busyAction === 'trim-below' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>Trim to Layer Below</span>
      </button>

      <label className="flex items-center gap-2 text-[10px] text-slate-400 cursor-pointer select-none hover:text-slate-200 pt-1">
        <input
          type="checkbox"
          checked={parentSelected}
          onChange={(e) => setParentSelected(e.target.checked)}
          className="w-3.5 h-3.5 rounded accent-sky-500"
        />
        <span>Auto-parent selected layer(s) to Null</span>
      </label>
    </section>
  );
};
