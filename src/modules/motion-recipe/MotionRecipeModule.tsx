import React, { useEffect, useMemo, useState } from 'react';
import { Code2, Copy, Loader2, Play, Save, Trash2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import { ScrubNumber } from '@/components/ScrubNumber';
import type { ModuleProps } from '@/modules/types';
import type { MotionRecipePayload, MotionRecipeType } from '@/types/plugin';

interface SavedRecipe {
  id: string;
  name: string;
  code: string;
}

const STORAGE_KEY = 'editflow_motion_recipes_v1';

const BUILTIN_RECIPES: Array<{
  id: MotionRecipeType;
  label: string;
  payload: MotionRecipePayload;
}> = [
  {
    id: 'stat-card',
    label: 'Stat Card',
    payload: {
      type: 'stat-card',
      from: 0,
      to: 350,
      prefix: '$',
      suffix: 'K',
      label: 'ANNUAL REVENUE',
      color: '#4ADE80',
      bgColor: '#0F131A',
      duration: 2.5,
    },
  },
  {
    id: 'bullet-list',
    label: 'Bullet List',
    payload: {
      type: 'bullet-list',
      items: ['Cut dead air fast', 'Add visual proof', 'Boost retention'],
      color: '#38BDF8',
      textColor: '#F5F5F5',
      duration: 3.5,
    },
  },
  {
    id: 'highlight-box',
    label: 'Highlight',
    payload: {
      type: 'highlight-box',
      text: 'This changed everything',
      color: '#FACC15',
      textColor: '#0B0D12',
      duration: 2.5,
    },
  },
  {
    id: 'progress-bar',
    label: 'Bar Chart',
    payload: {
      type: 'progress-bar',
      label: 'RETENTION RATE',
      percent: 78,
      color: '#4ADE80',
      bgColor: '#1E2430',
      duration: 2.5,
    },
  },
  {
    id: 'chapter-title',
    label: 'Chapter',
    payload: {
      type: 'chapter-title',
      kicker: 'PART 01',
      title: 'THE REAL SECRET',
      color: '#4ADE80',
      textColor: '#F5F5F5',
      duration: 2.8,
    },
  },
];

const ALLOWED_TYPES: MotionRecipeType[] = [
  'stat-card',
  'bullet-list',
  'highlight-box',
  'progress-bar',
  'chapter-title',
];

export const MotionRecipeModule: React.FC<ModuleProps> = ({ busyAction, runAction }) => {
  const [code, setCode] = useState(() =>
    JSON.stringify(BUILTIN_RECIPES[0].payload, null, 2)
  );
  const [saveName, setSaveName] = useState('');
  const [saved, setSaved] = useState<SavedRecipe[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedRecipe[];
        if (Array.isArray(parsed)) setSaved(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistSaved = (next: SavedRecipe[]) => {
    setSaved(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const parsedResult = useMemo<{
    ok: boolean;
    payload?: MotionRecipePayload;
    error?: string;
  }>(() => {
    try {
      const obj = JSON.parse(code) as Partial<MotionRecipePayload>;
      if (!obj || typeof obj !== 'object') {
        return { ok: false, error: 'JSON must be an object.' };
      }
      if (!obj.type || !ALLOWED_TYPES.includes(obj.type)) {
        return {
          ok: false,
          error: `type must be one of: ${ALLOWED_TYPES.join(', ')}`,
        };
      }
      return { ok: true, payload: obj as MotionRecipePayload };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
    }
  }, [code]);

  const currentDuration = parsedResult.payload?.duration ?? 2.5;
  const isBusy = busyAction === 'motion-recipe';

  const updateDuration = (nextDur: number) => {
    if (!parsedResult.ok || !parsedResult.payload) return;
    const updated = { ...parsedResult.payload, duration: nextDur };
    setCode(JSON.stringify(updated, null, 2));
  };

  const handleBuild = (override?: MotionRecipePayload) => {
    const target = override ?? parsedResult.payload;
    if (!target) return;
    void runAction('motion-recipe', () =>
      hostBridge.runMotionRecipe({ recipe: target })
    );
  };

  const handleSave = () => {
    const name = saveName.trim();
    if (!name || !parsedResult.ok) return;
    const item: SavedRecipe = {
      id: String(Date.now()),
      name,
      code,
    };
    persistSaved([item, ...saved].slice(0, 20));
    setSaveName('');
  };

  const handleDeleteSaved = (id: string) => {
    persistSaved(saved.filter((s) => s.id !== id));
  };

  const handleCopy = () => {
    try {
      void navigator.clipboard?.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="rounded-xl bg-[#181B22] border border-white/[0.08] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5 text-sky-400" />
          <h2 className="text-[12px] font-semibold text-white tracking-tight">
            Motion Recipe
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] text-slate-400">Dur</span>
          <ScrubNumber
            value={currentDuration}
            step={0.1}
            min={0.3}
            max={30}
            unit="s"
            precision={1}
            onLiveChange={updateDuration}
            onCommit={updateDuration}
          />
        </div>
      </div>

      {/* Built-in StoryZenic-style 1-Click Recipes */}
      <div className="flex flex-wrap gap-1">
        {BUILTIN_RECIPES.map((r) => {
          const isActive = parsedResult.payload?.type === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setCode(JSON.stringify(r.payload, null, 2))}
              className={`px-2 py-1 rounded text-[9.5px] font-medium border transition-colors ${
                isActive
                  ? 'bg-sky-500/20 border-sky-400/70 text-sky-200'
                  : 'bg-[#0F1115] border-white/[0.08] text-slate-300 hover:border-white/30 hover:text-white'
              }`}
            >
              {r.label}
            </button>
          );
        })}
      </div>

      {/* Code / JSON Input Box */}
      <div className="relative">
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          rows={7}
          className={`w-full p-2 rounded-lg bg-[#0B0D12] border text-[10px] font-mono leading-relaxed text-emerald-300 focus:outline-none resize-y ${
            parsedResult.ok
              ? 'border-white/[0.1] focus:border-sky-500'
              : 'border-red-500/60 focus:border-red-400'
          }`}
        />
        <button
          type="button"
          onClick={handleCopy}
          title="Copy JSON recipe"
          className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#1A1E27] hover:bg-[#252B37] border border-white/[0.1] text-[8.5px] text-slate-300 inline-flex items-center gap-1"
        >
          <Copy className="w-2.5 h-2.5" />
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      {!parsedResult.ok && (
        <p className="text-[9.5px] text-red-400 font-mono leading-tight">
          {parsedResult.error}
        </p>
      )}

      {/* Build Button */}
      <button
        type="button"
        disabled={isBusy || !parsedResult.ok}
        onClick={() => handleBuild()}
        className="w-full h-8 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
      >
        {isBusy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Play className="w-3 h-3 fill-current" />
        )}
        <span>{isBusy ? 'Building Scene...' : 'Build Animation'}</span>
      </button>

      {/* Save Custom Preset Row */}
      <div className="flex gap-1.5 pt-0.5">
        <input
          type="text"
          value={saveName}
          onChange={(e) => setSaveName(e.target.value)}
          placeholder="Preset name to save..."
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSave();
          }}
          className="flex-1 h-6 px-2 rounded bg-[#0F1115] border border-white/[0.1] text-[10px] text-white focus:outline-none focus:border-sky-500"
        />
        <button
          type="button"
          disabled={!saveName.trim() || !parsedResult.ok}
          onClick={handleSave}
          className="h-6 px-2 rounded bg-[#252A34] hover:bg-[#303643] disabled:opacity-40 border border-white/[0.1] text-[10px] text-slate-100 inline-flex items-center gap-1"
        >
          <Save className="w-2.5 h-2.5" />
          <span>Save</span>
        </button>
      </div>

      {/* Saved Custom Presets */}
      {saved.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-white/[0.06]">
          <div className="text-[9px] uppercase tracking-wider text-slate-400">
            Saved Recipes ({saved.length})
          </div>
          <div className="flex flex-wrap gap-1">
            {saved.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center rounded bg-[#0F1115] border border-white/[0.1] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setCode(item.code)}
                  className="px-2 py-0.5 text-[9.5px] text-slate-200 hover:bg-white/[0.06]"
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSaved(item.id)}
                  title="Delete saved recipe"
                  className="px-1 py-0.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="text-[9px] text-slate-500 leading-snug">
        Paste any JSON recipe to generate editable native AE layers &amp; keyframes at the playhead (1-step Ctrl+Z undo).
      </p>
    </section>
  );
};
