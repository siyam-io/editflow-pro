import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import { PLUGIN_MODULES } from '@/modules/registry';
import type { HostContextInfo, HostResponse } from '@/types/plugin';

export default function App() {
  const [hostInfo, setHostInfo] = useState<HostContextInfo>({
    host: 'MOCK',
    appVersion: '',
    isMock: true,
    activeCompName: '—',
    selectedLayerCount: 0,
  });
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    void hostBridge.getContext().then(setHostInfo);
  }, []);

  const runAction = async (key: string, fn: () => Promise<HostResponse>) => {
    setBusyAction(key);
    try {
      const res = await fn();
      setStatus({ ok: res.ok, message: res.message });
    } catch (err) {
      setStatus({ ok: false, message: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const visibleModules =
    activeFilter === 'all'
      ? PLUGIN_MODULES.filter((m) => !m.hideInAll)
      : PLUGIN_MODULES.filter((m) => m.id === activeFilter);

  const hostBadge = hostInfo.host === 'AEFT' ? 'AE' : hostInfo.host === 'PPRO' ? 'PR' : 'DEMO';

  return (
    <div className="h-screen w-screen flex flex-col bg-[#121316] text-slate-100 overflow-hidden">
      {/* Minimal Top Bar */}
      <header className="shrink-0 px-3 py-2 flex flex-col gap-1.5 border-b border-white/[0.06] bg-[#16181C]">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-bold tracking-tight text-white">EditFlow</span>
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.07] text-slate-300">
            {hostBadge}
          </span>
        </div>

        {/* Auto-scaling module pills */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
              activeFilter === 'all'
                ? 'bg-[#1D8CE0] text-white'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
            }`}
          >
            All
          </button>
          {PLUGIN_MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveFilter(m.id)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                activeFilter === m.id
                  ? 'bg-[#1D8CE0] text-white'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
              }`}
            >
              {m.shortLabel}
            </button>
          ))}
        </div>
      </header>

      {/* Module Workspace */}
      <main className="flex-1 overflow-y-auto p-3 space-y-3">
        {visibleModules.map((mod) => {
          const ModuleComponent = mod.component;
          return (
            <ModuleComponent
              key={mod.id}
              busyAction={busyAction}
              runAction={runAction}
            />
          );
        })}
      </main>

      {/* Compact Status Footer */}
      {status && (
        <footer
          className={`shrink-0 px-3 py-1.5 border-t text-[10px] flex items-center gap-1.5 ${
            status.ok
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
              : 'bg-red-500/10 border-red-500/25 text-red-200'
          }`}
        >
          {status.ok ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
          )}
          <span className="truncate">{status.message}</span>
        </footer>
      )}
    </div>
  );
}
