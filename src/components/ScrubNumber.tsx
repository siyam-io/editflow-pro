import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Shared Adobe After Effects / Premiere Pro style Hot-Text Scrub Number.
 * Use this component for ALL numeric dials/inputs in EditFlow Pro (and future modules).
 *
 * - Left-drag OR Right-drag horizontally to scrub value smoothly
 * - Shift = 10x faster | Alt = 0.1x precision
 * - Single click (no drag) = type exact number (Enter to commit, Esc to cancel)
 */
export interface ScrubNumberProps {
  value: number;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  precision?: number;
  className?: string;
  onLiveChange?: (val: number) => void;
  onCommit: (val: number) => void;
}

export const ScrubNumber: React.FC<ScrubNumberProps> = ({
  value,
  step = 1,
  min,
  max,
  unit = '',
  precision = 2,
  className = '',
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

  const factor = Math.pow(10, precision);

  const roundVal = useCallback(
    (n: number) => Math.round(n * factor) / factor,
    [factor]
  );

  useEffect(() => {
    if (!editing && !scrubbing) {
      setDraft(String(roundVal(value)));
    }
  }, [value, editing, scrubbing, roundVal]);

  const clamp = useCallback(
    (n: number) => {
      let v = n;
      if (typeof min === 'number') v = Math.max(min, v);
      if (typeof max === 'number') v = Math.min(max, v);
      return roundVal(v);
    },
    [min, max, roundVal]
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Support BOTH Left-click (0) and Right-click (2) horizontal scrubbing like AE/Pr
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
        step={step}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEditing(false);
          const n = parseFloat(draft);
          if (!isNaN(n)) {
            const c = clamp(n);
            onLiveChange?.(c);
            onCommit(c);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            setEditing(false);
            const n = parseFloat(draft);
            if (!isNaN(n)) {
              const c = clamp(n);
              onLiveChange?.(c);
              onCommit(c);
            }
          } else if (e.key === 'Escape') {
            setEditing(false);
            setDraft(String(roundVal(value)));
          }
        }}
        className={`min-w-[46px] h-6 px-1.5 rounded bg-[#0B0D12] border border-sky-500 text-[10.5px] font-mono text-sky-300 text-right focus:outline-none ${className}`}
      />
    );
  }

  return (
    <button
      type="button"
      onMouseDown={handleMouseDown}
      onContextMenu={(e) => e.preventDefault()}
      title="Drag Left/Right (left or right mouse) to adjust · Shift = 10× · Alt = 0.1× · Click to type"
      className={`h-6 px-1.5 rounded font-mono text-[10.5px] text-right tabular-nums cursor-ew-resize select-none transition-colors border ${
        scrubbing
          ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.28)]'
          : 'bg-[#0F1115] border-white/[0.08] text-sky-400 hover:border-sky-400/50 hover:text-sky-300'
      } ${className}`}
    >
      <span className="border-b border-dotted border-sky-400/50">
        {draft}
        {unit}
      </span>
    </button>
  );
};
