import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  Move,
  Palette,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { InspectorUpdateParams, LayerInspectionData } from '@/types/plugin';

/* ───────────────────────────────────────────────────────────────────────────
 * Premiere Pro / After Effects style Hot-Text Scrub Number
 * - Left-drag OR Right-drag horizontally to scrub value smoothly
 * - Shift = 10x faster | Alt = 0.1x precision
 * - Single click (no drag) = type exact number
 * ─────────────────────────────────────────────────────────────────────────*/
interface ScrubNumberProps {
  value: number;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  onLiveChange?: (val: number) => void;
  onCommit: (val: number) => void;
}

const ScrubNumber: React.FC<ScrubNumberProps> = ({
  value,
  step = 1,
  min,
  max,
  unit = '',
  onLiveChange,
  onCommit,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [scrubbing, setScrubbing] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startVal: number;
    moved: boolean;
    lastVal: number;
  } | null>(null);

  useEffect(() => {
    if (!editing && !scrubbing) setDraft(String(Math.round(value * 100) / 100));
  }, [value, editing, scrubbing]);

  const clamp = useCallback(
    (n: number) => {
      let v = n;
      if (typeof min === 'number') v = Math.max(min, v);
      if (typeof max === 'number') v = Math.min(max, v);
      return Math.round(v * 100) / 100;
    },
    [min, max]
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Allow BOTH Left click (0) AND Right click (2) scrubbing just like AE/Pr!
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();

    dragRef.current = {
      startX: e.clientX,
      startVal: value,
      moved: false,
      lastVal: value,
    };
    setScrubbing(true);

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      if (Math.abs(dx) > 2) dragRef.current.moved = true;
      const mult = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      const next = clamp(dragRef.current.startVal + dx * step * 0.5 * mult);
      dragRef.current.lastVal = next;
      setDraft(String(next));
      onLiveChange?.(next);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setScrubbing(false);
      if (!dragRef.current) return;
      const { moved, lastVal } = dragRef.current;
      dragRef.current = null;
      if (moved) {
        onCommit(lastVal);
      } else {
        setEditing(true);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (editing) {
    return (
      <input
        autoFocus
        type="number"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEditing(false);
          const n = parseFloat(draft);
          if (!isNaN(n)) onCommit(clamp(n));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            setEditing(false);
            const n = parseFloat(draft);
            if (!isNaN(n)) onCommit(clamp(n));
          } else if (e.key === 'Escape') {
            setEditing(false);
            setDraft(String(value));
          }
        }}
        className="w-full min-w-[46px] h-6 px-1.5 rounded bg-[#0B0D12] border border-sky-500 text-[10.5px] font-mono text-sky-300 text-right focus:outline-none"
      />
    );
  }

  return (
    <button
      type="button"
      onMouseDown={handleMouseDown}
      onContextMenu={(e) => e.preventDefault()}
      title="Drag Left/Right (left or right mouse) to adjust · Shift = 10x · Alt = 0.1x · Click to type"
      className={`h-6 px-1.5 rounded font-mono text-[10.5px] text-right tabular-nums cursor-ew-resize select-none transition-colors border ${
        scrubbing
          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
          : 'bg-[#0F1115] border-white/[0.08] text-sky-400 hover:border-sky-400/50 hover:text-sky-300'
      }`}
    >
      <span className="border-b border-dotted border-sky-400/50">
        {draft}
        {unit}
      </span>
    </button>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * Pro Inspector Dashboard (Premiere Pro Effect Controls inspired)
 * ─────────────────────────────────────────────────────────────────────────*/
export const InspectorModule: React.FC<ModuleProps> = ({ runAction }) => {
  const [data, setData] = useState<LayerInspectionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedFx, setExpandedFx] = useState<Record<number, boolean>>({});
  const [textDraft, setTextDraft] = useState('');
  const interactingRef = useRef(false);
  const lastEditAtRef = useRef(0);
  const inFlightRef = useRef(false);
  const pendingRef = useRef<InspectorUpdateParams | null>(null);
  const timerRef = useRef<number | null>(null);
  const textTimerRef = useRef<number | null>(null);

  const flushPending = useCallback(async () => {
    if (inFlightRef.current || !pendingRef.current) return;
    const next = pendingRef.current;
    pendingRef.current = null;
    inFlightRef.current = true;
    try {
      await hostBridge.updateLayerProperty(next);
    } finally {
      inFlightRef.current = false;
      if (pendingRef.current) {
        void flushPending();
      }
    }
  }, []);

  // Throttled live push so scrubbing/dragging updates AE in real time without flooding IPC
  const pushLive = useCallback(
    (params: InspectorUpdateParams) => {
      interactingRef.current = true;
      lastEditAtRef.current = Date.now();
      pendingRef.current = params;
      if (timerRef.current !== null) return;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void flushPending();
      }, 55);
    },
    [flushPending]
  );

  const fetchLayer = useCallback(async (silent = false) => {
    if (silent && (interactingRef.current || inFlightRef.current || Date.now() - lastEditAtRef.current < 450)) {
      return;
    }
    if (!silent) setLoading(true);
    try {
      const res = await hostBridge.inspectSelectedLayer();
      if (res.ok && res.data) {
        if (silent && (interactingRef.current || Date.now() - lastEditAtRef.current < 450)) return;
        setData(res.data);
        if (res.data.text) {
          setTextDraft(res.data.text.content);
        }
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLayer(false);
    const id = window.setInterval(() => {
      void fetchLayer(true);
    }, 950);
    return () => {
      window.clearInterval(id);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (textTimerRef.current !== null) window.clearTimeout(textTimerRef.current);
    };
  }, [fetchLayer]);

  const applyEdit = useCallback(
    async (params: InspectorUpdateParams) => {
      // Cancel any queued live throttle for the same edit and send the exact final value
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      pendingRef.current = null;
      interactingRef.current = true;
      lastEditAtRef.current = Date.now();
      try {
        await runAction('inspector-edit', () => hostBridge.updateLayerProperty(params));
        lastEditAtRef.current = Date.now();
      } finally {
        interactingRef.current = false;
      }
      await fetchLayer(true);
    },
    [runAction, fetchLayer]
  );

  const patchTransform = useCallback(
    (patch: Partial<NonNullable<LayerInspectionData['transform']>>) => {
      setData((prev) =>
        prev && prev.transform ? { ...prev, transform: { ...prev.transform, ...patch } } : prev
      );
    },
    []
  );

  const patchText = useCallback(
    (patch: Partial<NonNullable<LayerInspectionData['text']>>) => {
      setData((prev) => (prev && prev.text ? { ...prev, text: { ...prev.text, ...patch } } : prev));
    },
    []
  );

  const patchShapeStyle = useCallback(
    (idx: number, patch: Partial<NonNullable<LayerInspectionData['shapeStyles']>[number]>) => {
      setData((prev) => {
        if (!prev || !prev.shapeStyles) return prev;
        const next = prev.shapeStyles.slice();
        next[idx] = { ...next[idx], ...patch };
        return { ...prev, shapeStyles: next };
      });
    },
    []
  );

  const patchEffectParam = useCallback(
    (fxIndex: number, paramIndex: number, value: number | string) => {
      setData((prev) => {
        if (!prev || !prev.effects) return prev;
        const nextFx = prev.effects.map((fx) => {
          if (fx.index !== fxIndex || !fx.params) return fx;
          return {
            ...fx,
            params: fx.params.map((pr) => (pr.index === paramIndex ? { ...pr, value } : pr)),
          };
        });
        return { ...prev, effects: nextFx };
      });
    },
    []
  );

  if (!data || !data.hasLayer) {
    return (
      <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-5 text-center space-y-2.5">
        <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center mx-auto">
          <Sliders className="w-4 h-4" />
        </div>
        <div>
          <div className="text-[12.5px] font-semibold text-white">Pro Layer Inspector</div>
          <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
            Click any Text, Shape, or Video layer in After Effects to inspect &amp; edit everything here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchLayer(false)}
          className="h-7 px-3 rounded-md bg-[#252A34] hover:bg-[#303643] border border-white/[0.1] text-[10.5px] text-slate-100 inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </section>
    );
  }

  const tr = data.transform;

  return (
    <div className="space-y-2">
      {/* Pro Dashboard Header Strip */}
      <section className="rounded-xl bg-gradient-to-b from-[#1E222B] to-[#171A21] border border-white/[0.09] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30 shrink-0">
                #{data.index}
              </span>
              <h2 className="text-[12px] font-bold text-white truncate">{data.name}</h2>
            </div>
            <div className="flex items-center gap-1.5 text-[9px] text-slate-400 mt-1 font-mono">
              <span className="px-1 py-[1px] rounded bg-white/[0.06] text-slate-300">
                {data.type?.replace('Layer', '')}
              </span>
              <span>
                {data.inPoint}s → {data.outPoint}s
              </span>
              {data.parentName && (
                <span className="truncate text-amber-300/80">↳ {data.parentName}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              title="Toggle visibility"
              onClick={() => void applyEdit({ action: 'set-enabled', value: !data.enabled })}
              className="w-7 h-7 rounded-md bg-[#0F1115] border border-white/[0.1] flex items-center justify-center hover:border-sky-400"
            >
              {data.enabled ? (
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-slate-500" />
              )}
            </button>
            <button
              type="button"
              title="Refresh layer"
              onClick={() => void fetchLayer(false)}
              className="w-7 h-7 rounded-md bg-[#0F1115] border border-white/[0.1] flex items-center justify-center text-slate-300 hover:border-sky-400"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        <div className="mt-1.5 pt-1.5 border-t border-white/[0.05] text-[8.5px] text-slate-400 flex items-center justify-between">
          <span>Drag blue values left/right (Left or Right mouse)</span>
          <span className="font-mono text-sky-400/80">Shift: 10× · Alt: 0.1×</span>
        </div>
      </section>

      {/* Transform Panel (Premiere Effect Controls Style) */}
      {tr && (
        <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-2.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            <Move className="w-3 h-3 text-sky-400" />
            <span>Motion / Transform</span>
          </div>

          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5">
            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
              <span>Pos X</span>
              <ScrubNumber
                value={tr.posX}
                step={2}
                onLiveChange={(v) => {
                  patchTransform({ posX: v });
                  pushLive({ action: 'set-pos-x', value: v });
                }}
                onCommit={(v) => {
                  patchTransform({ posX: v });
                  void applyEdit({ action: 'set-pos-x', value: v });
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
              <span>Pos Y</span>
              <ScrubNumber
                value={tr.posY}
                step={2}
                onLiveChange={(v) => {
                  patchTransform({ posY: v });
                  pushLive({ action: 'set-pos-y', value: v });
                }}
                onCommit={(v) => {
                  patchTransform({ posY: v });
                  void applyEdit({ action: 'set-pos-y', value: v });
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
              <span>Scale</span>
              <ScrubNumber
                value={tr.scaleX}
                step={1}
                min={0}
                max={2000}
                unit="%"
                onLiveChange={(v) => {
                  patchTransform({ scaleX: v, scaleY: v });
                  pushLive({ action: 'set-scale', value: v });
                }}
                onCommit={(v) => {
                  patchTransform({ scaleX: v, scaleY: v });
                  void applyEdit({ action: 'set-scale', value: v });
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
              <span>Rotate</span>
              <ScrubNumber
                value={tr.rotation}
                step={1}
                unit="°"
                onLiveChange={(v) => {
                  patchTransform({ rotation: v });
                  pushLive({ action: 'set-rotation', value: v });
                }}
                onCommit={(v) => {
                  patchTransform({ rotation: v });
                  void applyEdit({ action: 'set-rotation', value: v });
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-0.5 text-[10px] text-slate-400">
            <span className="w-11 shrink-0">Opacity</span>
            <input
              type="range"
              min={0}
              max={100}
              value={tr.opacity}
              onChange={(e) => {
                const v = Number(e.target.value);
                patchTransform({ opacity: v });
                pushLive({ action: 'set-opacity', value: v });
              }}
              onMouseUp={(e) => {
                const v = Number(e.currentTarget.value);
                patchTransform({ opacity: v });
                void applyEdit({ action: 'set-opacity', value: v });
              }}
              className="flex-1 accent-sky-500 h-1 bg-white/15 rounded cursor-pointer"
            />
            <ScrubNumber
              value={tr.opacity}
              step={1}
              min={0}
              max={100}
              unit="%"
              onLiveChange={(v) => {
                patchTransform({ opacity: v });
                pushLive({ action: 'set-opacity', value: v });
              }}
              onCommit={(v) => {
                patchTransform({ opacity: v });
                void applyEdit({ action: 'set-opacity', value: v });
              }}
            />
          </div>
        </section>
      )}

      {/* Text Style Editor */}
      {data.text && (
        <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              <Type className="w-3 h-3 text-emerald-400" />
              <span>Text &amp; Font</span>
            </div>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300 truncate max-w-[140px]">
              {data.text.font}
            </span>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={textDraft}
              onChange={(e) => {
                const val = e.target.value;
                setTextDraft(val);
                interactingRef.current = true;
                lastEditAtRef.current = Date.now();
                if (textTimerRef.current !== null) window.clearTimeout(textTimerRef.current);
                textTimerRef.current = window.setTimeout(() => {
                  textTimerRef.current = null;
                  pushLive({ action: 'set-text-content', value: val });
                }, 140);
              }}
              onBlur={() => {
                if (textTimerRef.current !== null) {
                  window.clearTimeout(textTimerRef.current);
                  textTimerRef.current = null;
                }
                void applyEdit({ action: 'set-text-content', value: textDraft });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (textTimerRef.current !== null) {
                    window.clearTimeout(textTimerRef.current);
                    textTimerRef.current = null;
                  }
                  void applyEdit({ action: 'set-text-content', value: textDraft });
                }
              }}
              className="flex-1 h-7 px-2 rounded bg-[#0F1115] border border-white/[0.12] text-[11px] text-white focus:outline-none focus:border-sky-500"
            />
            <input
              type="color"
              value={data.text.fillColor}
              onChange={(e) => {
                const c = e.target.value;
                patchText({ fillColor: c });
                pushLive({ action: 'set-text-color', value: c });
              }}
              onBlur={(e) => void applyEdit({ action: 'set-text-color', value: e.target.value })}
              title="Text Fill Color"
              className="w-8 h-7 rounded bg-transparent border border-white/[0.18] cursor-pointer p-0 shrink-0"
            />
          </div>

          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
              <span>Size</span>
              <ScrubNumber
                value={data.text.fontSize}
                step={1}
                min={4}
                max={1000}
                unit="px"
                onLiveChange={(v) => {
                  patchText({ fontSize: v });
                  pushLive({ action: 'set-text-size', value: v });
                }}
                onCommit={(v) => {
                  patchText({ fontSize: v });
                  void applyEdit({ action: 'set-text-size', value: v });
                }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
              <span>Track</span>
              <ScrubNumber
                value={data.text.tracking}
                step={2}
                min={-500}
                max={1000}
                onLiveChange={(v) => {
                  patchText({ tracking: v });
                  pushLive({ action: 'set-text-tracking', value: v });
                }}
                onCommit={(v) => {
                  patchText({ tracking: v });
                  void applyEdit({ action: 'set-text-tracking', value: v });
                }}
              />
            </div>
          </div>
        </section>
      )}

      {/* Shape Styles (LIVE EDITABLE Fill & Stroke Colors + Width + Opacity!) */}
      {data.shapeStyles && data.shapeStyles.length > 0 && (
        <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-2.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            <Palette className="w-3 h-3 text-pink-400" />
            <span>Shape Fill &amp; Stroke</span>
          </div>

          {data.shapeStyles.map((st, idx) => (
            <div
              key={`${st.name}-${idx}`}
              className="rounded-lg bg-[#0F1115] border border-white/[0.07] p-2 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="color"
                    value={st.color}
                    onChange={(e) => {
                      const c = e.target.value;
                      patchShapeStyle(idx, { color: c });
                      pushLive({ action: 'set-shape-color', path: st.path, value: c });
                    }}
                    onBlur={(e) =>
                      void applyEdit({
                        action: 'set-shape-color',
                        path: st.path,
                        value: e.target.value,
                      })
                    }
                    title={`Edit ${st.name} color`}
                    className="w-6 h-5 rounded bg-transparent border border-white/25 cursor-pointer p-0 shrink-0"
                  />
                  <span className="text-[10.5px] font-medium text-slate-100 truncate">
                    {st.name}
                  </span>
                </div>
                <span className="text-[9px] font-mono text-slate-400 shrink-0">
                  {st.color}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between text-[9.5px] text-slate-400">
                  <span>Opacity</span>
                  <ScrubNumber
                    value={st.opacity ?? 100}
                    step={1}
                    min={0}
                    max={100}
                    unit="%"
                    onLiveChange={(v) => {
                      patchShapeStyle(idx, { opacity: v });
                      pushLive({ action: 'set-shape-opacity', path: st.path, value: v });
                    }}
                    onCommit={(v) => {
                      patchShapeStyle(idx, { opacity: v });
                      void applyEdit({ action: 'set-shape-opacity', path: st.path, value: v });
                    }}
                  />
                </div>
                {st.kind === 'stroke' && (
                  <div className="flex items-center justify-between text-[9.5px] text-slate-400">
                    <span>Width</span>
                    <ScrubNumber
                      value={st.width ?? 1}
                      step={0.5}
                      min={0}
                      max={300}
                      unit="px"
                      onLiveChange={(v) => {
                        patchShapeStyle(idx, { width: v });
                        pushLive({ action: 'set-shape-width', path: st.path, value: v });
                      }}
                      onCommit={(v) => {
                        patchShapeStyle(idx, { width: v });
                        void applyEdit({ action: 'set-shape-width', path: st.path, value: v });
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Effects (Expandable Pro Controls!) */}
      <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-2.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>Effects ({data.effects?.length ?? 0})</span>
          </div>
        </div>

        {!data.effects || data.effects.length === 0 ? (
          <p className="text-[10px] text-slate-500">No effects applied.</p>
        ) : (
          data.effects.map((fx) => {
            const isOpen = Boolean(expandedFx[fx.index]);
            const hasParams = fx.params && fx.params.length > 0;
            return (
              <div
                key={fx.index}
                className="rounded-lg bg-[#0F1115] border border-white/[0.07] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedFx((prev) => ({ ...prev, [fx.index]: !prev[fx.index] }))
                    }
                    className="flex items-center gap-1 min-w-0 flex-1 text-left"
                  >
                    {hasParams ? (
                      isOpen ? (
                        <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                      )
                    ) : (
                      <span className="w-3 shrink-0" />
                    )}
                    <span
                      className={`text-[10.5px] font-medium truncate ${
                        fx.enabled ? 'text-slate-100' : 'text-slate-500 line-through'
                      }`}
                    >
                      {fx.name}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void applyEdit({ action: 'toggle-effect', index: fx.index })}
                      className="p-1 rounded hover:bg-white/10"
                      title="Toggle effect"
                    >
                      {fx.enabled ? (
                        <Eye className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <EyeOff className="w-3 h-3 text-slate-500" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void applyEdit({ action: 'remove-effect', index: fx.index })}
                      className="p-1 rounded hover:bg-red-500/20 text-red-400"
                      title="Delete effect"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {isOpen && hasParams && (
                  <div className="px-2.5 pb-2 pt-1 space-y-1 border-t border-white/[0.06] bg-[#0B0D12]">
                    {fx.params!.map((pr) => (
                      <div
                        key={pr.index}
                        className="flex items-center justify-between gap-2 text-[9.5px] text-slate-400"
                      >
                        <span className="truncate">{pr.name}</span>
                        {pr.kind === 'color' ? (
                          <input
                            type="color"
                            value={String(pr.value)}
                            onChange={(e) => {
                              const c = e.target.value;
                              patchEffectParam(fx.index, pr.index, c);
                              pushLive({
                                action: 'set-effect-param',
                                index: fx.index,
                                paramIndex: pr.index,
                                value: c,
                              });
                            }}
                            onBlur={(e) =>
                              void applyEdit({
                                action: 'set-effect-param',
                                index: fx.index,
                                paramIndex: pr.index,
                                value: e.target.value,
                              })
                            }
                            className="w-7 h-5 rounded bg-transparent border border-white/25 cursor-pointer p-0 shrink-0"
                          />
                        ) : (
                          <ScrubNumber
                            value={Number(pr.value)}
                            step={1}
                            onLiveChange={(v) => {
                              patchEffectParam(fx.index, pr.index, v);
                              pushLive({
                                action: 'set-effect-param',
                                index: fx.index,
                                paramIndex: pr.index,
                                value: v,
                              });
                            }}
                            onCommit={(v) => {
                              patchEffectParam(fx.index, pr.index, v);
                              void applyEdit({
                                action: 'set-effect-param',
                                index: fx.index,
                                paramIndex: pr.index,
                                value: v,
                              });
                            }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* Text Animators & Masks */}
      {((data.animators && data.animators.length > 0) || (data.masks && data.masks.length > 0)) && (
        <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-2.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
            <Layers className="w-3 h-3 text-purple-400" />
            <span>Animators &amp; Masks</span>
          </div>

          {data.animators?.map((an) => (
            <div
              key={`an-${an.index}`}
              className="flex items-center justify-between gap-2 bg-[#0F1115] rounded px-2 py-1 border border-white/[0.06]"
            >
              <span
                className={`text-[10px] truncate ${
                  an.enabled ? 'text-slate-100' : 'text-slate-500 line-through'
                }`}
              >
                {an.name}
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void applyEdit({ action: 'toggle-animator', index: an.index })}
                  className="p-1 rounded hover:bg-white/10"
                >
                  {an.enabled ? (
                    <Eye className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <EyeOff className="w-3 h-3 text-slate-500" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void applyEdit({ action: 'remove-animator', index: an.index })}
                  className="p-1 rounded hover:bg-red-500/20 text-red-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}

          {data.masks?.map((mk) => (
            <div
              key={`mk-${mk.index}`}
              className="flex items-center justify-between gap-2 bg-[#0F1115] rounded px-2 py-1 border border-white/[0.06]"
            >
              <span className="text-[10px] text-slate-100 truncate">{mk.name}</span>
              <button
                type="button"
                onClick={() => void applyEdit({ action: 'toggle-mask-inverted', index: mk.index })}
                className={`px-2 py-0.5 rounded text-[9px] font-medium border ${
                  mk.inverted
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-white/[0.04] border-white/[0.1] text-slate-400'
                }`}
              >
                {mk.inverted ? 'Inverted ON' : 'Invert'}
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
