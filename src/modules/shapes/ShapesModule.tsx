import React, { useState } from 'react';
import {
  Circle,
  Loader2,
  Minus,
  RectangleHorizontal,
  Sparkles,
  Square,
  Triangle,
} from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { ShapePresetId } from '@/types/plugin';

const SHAPE_PRESETS: {
  id: ShapePresetId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'pill', label: 'Pill Box', icon: RectangleHorizontal },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'glow-circle', label: 'Glow Circle', icon: Sparkles },
  { id: 'ring', label: 'Ring', icon: Circle },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'triangle', label: 'Triangle', icon: Triangle },
];

const QUICK_COLORS = ['#0B0D10', '#FFFFFF', '#22C55E', '#1D8CE0'];

export const ShapesModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [color, setColor] = useState('#22C55E');

  const handleCreate = (shapeType: ShapePresetId) => {
    void runAction(`shape-${shapeType}`, () =>
      hostBridge.createShape({ shapeType, color })
    );
  };

  return (
    <section className="rounded-xl bg-[#1A1C21] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[12px] font-semibold text-white tracking-tight">
          Quick Shapes
        </h2>

        {/* Quick color swatches + custom picker */}
        <div className="flex items-center gap-1">
          {QUICK_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setColor(hex)}
              title={hex}
              className={`w-4 h-4 rounded-full border transition-transform ${
                color.toLowerCase() === hex.toLowerCase()
                  ? 'border-white scale-110'
                  : 'border-white/25 hover:scale-105'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            title="Custom shape color"
            className="w-5 h-5 rounded bg-transparent border border-white/[0.15] cursor-pointer p-0"
          />
        </div>
      </div>

      {/* Preset Shape Buttons */}
      <div className="grid grid-cols-2 gap-1.5">
        {SHAPE_PRESETS.map((sh) => {
          const Icon = sh.icon;
          const busy = busyAction === `shape-${sh.id}`;
          return (
            <button
              key={sh.id}
              type="button"
              disabled={busy}
              onClick={() => handleCreate(sh.id)}
              className="h-8 px-2.5 rounded-md bg-transparent hover:bg-white/[0.06] active:scale-[0.99] border border-white/[0.14] hover:border-sky-400/60 text-slate-100 text-[11px] font-medium flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
              ) : (
                <Icon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              )}
              <span className="truncate">{sh.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
