import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { GitBranch, RefreshCw } from 'lucide-react';
import { hostBridge } from '@/bridge/hostBridge';
import type { ModuleProps } from '@/modules/types';
import type { GraphEdge, GraphEdgeKind, GraphNode, LayerGraphData } from '@/types/plugin';

const EDGE_COLORS: Record<GraphEdgeKind, { stroke: string; label: string; dot: string }> = {
  parent: { stroke: '#38BDF8', label: 'Parent', dot: 'bg-sky-400' },
  matte: { stroke: '#34D399', label: 'Matte', dot: 'bg-emerald-400' },
  expr: { stroke: '#FBBF24', label: 'Expr', dot: 'bg-amber-400' },
};

const TYPE_BADGE: Record<string, string> = {
  Text: 'bg-indigo-500/20 text-indigo-300',
  Shape: 'bg-pink-500/20 text-pink-300',
  Null: 'bg-amber-500/20 text-amber-300',
  Adj: 'bg-purple-500/20 text-purple-300',
  AV: 'bg-slate-500/20 text-slate-300',
};

export const LayerGraphModule: React.FC<ModuleProps> = ({ runAction }) => {
  const [graph, setGraph] = useState<LayerGraphData | null>(null);
  const [loading, setLoading] = useState(false);
  const [connectedOnly, setConnectedOnly] = useState(true);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hostBridge.getLayerGraph();
      if (res.ok && res.data) {
        setGraph(res.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  const { nodes, edges, counts } = useMemo(() => {
    if (!graph) return { nodes: [] as GraphNode[], edges: [] as GraphEdge[], counts: { parent: 0, matte: 0, expr: 0 } };
    const connectedIds = new Set<number>();
    const c = { parent: 0, matte: 0, expr: 0 };
    for (const e of graph.edges) {
      connectedIds.add(e.from);
      connectedIds.add(e.to);
      c[e.kind] = (c[e.kind] || 0) + 1;
    }
    const filteredNodes = connectedOnly
      ? graph.nodes.filter((n) => connectedIds.has(n.index))
      : graph.nodes;
    return { nodes: filteredNodes, edges: graph.edges, counts: c };
  }, [graph, connectedOnly]);

  // Layout nodes into two clean columns: Drivers/Targets (right) & Children (left)
  const layout = useMemo(() => {
    const targetIds = new Set(edges.map((e) => e.to));
    const sourceIds = new Set(edges.map((e) => e.from));

    const leftNodes: GraphNode[] = [];
    const rightNodes: GraphNode[] = [];
    for (const n of nodes) {
      if (targetIds.has(n.index) && !sourceIds.has(n.index)) {
        rightNodes.push(n);
      } else if (sourceIds.has(n.index)) {
        leftNodes.push(n);
      } else {
        leftNodes.push(n);
      }
    }

    const nodeW = 132;
    const nodeH = 34;
    const gapY = 10;
    const leftX = 8;
    const rightX = 176;
    const topPad = 10;

    const pos = new Map<number, { x: number; y: number }>();
    leftNodes.forEach((n, i) => {
      pos.set(n.index, { x: leftX, y: topPad + i * (nodeH + gapY) });
    });
    rightNodes.forEach((n, i) => {
      pos.set(n.index, { x: rightX, y: topPad + i * (nodeH + gapY) });
    });

    const maxRows = Math.max(leftNodes.length, rightNodes.length, 1);
    const height = Math.max(120, topPad * 2 + maxRows * (nodeH + gapY));
    const width = rightNodes.length > 0 ? rightX + nodeW + 8 : leftX + nodeW + 8;

    return { pos, nodeW, nodeH, height, width };
  }, [nodes, edges]);

  const handleSelectNode = async (idx: number) => {
    await runAction('select-layer', () => hostBridge.selectLayerByIndex(idx));
    void loadGraph();
  };

  return (
    <div className="space-y-2.5">
      {/* Header + Controls */}
      <section className="rounded-xl bg-gradient-to-b from-[#1E222B] to-[#171A21] border border-white/[0.09] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <GitBranch className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <h2 className="text-[12px] font-bold text-white truncate">
              Layer Graph
            </h2>
            {graph && (
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300 shrink-0">
                {edges.length} link{edges.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setConnectedOnly((v) => !v)}
              className={`h-6 px-2 rounded text-[9.5px] font-medium border transition-colors ${
                connectedOnly
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                  : 'bg-[#0F1115] border-white/[0.1] text-slate-400'
              }`}
            >
              {connectedOnly ? 'Linked' : 'All'}
            </button>
            <button
              type="button"
              title="Refresh Graph"
              onClick={() => void loadGraph()}
              className="w-6 h-6 rounded bg-[#0F1115] border border-white/[0.1] flex items-center justify-center text-slate-300 hover:border-sky-400"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Color Legend */}
        <div className="flex items-center gap-3 text-[9.5px] text-slate-300">
          {(Object.keys(EDGE_COLORS) as GraphEdgeKind[]).map((kind) => (
            <span key={kind} className="flex items-center gap-1">
              <span className={`w-2 h-2 rounded-full ${EDGE_COLORS[kind].dot}`} />
              <span>{EDGE_COLORS[kind].label}</span>
              <span className="font-mono text-slate-500">({counts[kind]})</span>
            </span>
          ))}
        </div>
      </section>

      {/* Visual Node Graph Canvas */}
      <section className="rounded-xl bg-[#0D1015] border border-white/[0.08] p-2 overflow-auto">
        {nodes.length === 0 ? (
          <div className="py-8 text-center space-y-1">
            <p className="text-[11px] font-medium text-slate-300">No linked layers found</p>
            <p className="text-[9.5px] text-slate-500">
              Parent a layer, add a Track Matte, or link via Expression — then tap Refresh.
            </p>
          </div>
        ) : (
          <div className="relative mx-auto" style={{ width: layout.width, height: layout.height }}>
            {/* Curved Bezier Connection Arrows */}
            <svg
              width={layout.width}
              height={layout.height}
              className="absolute inset-0 pointer-events-none"
            >
              <defs>
                {(Object.keys(EDGE_COLORS) as GraphEdgeKind[]).map((k) => (
                  <marker
                    key={k}
                    id={`arrow-${k}`}
                    markerWidth="6"
                    markerHeight="6"
                    refX="5"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill={EDGE_COLORS[k].stroke} />
                  </marker>
                ))}
              </defs>

              {edges.map((e, i) => {
                const a = layout.pos.get(e.from);
                const b = layout.pos.get(e.to);
                if (!a || !b) return null;

                const sameCol = a.x === b.x;
                const x1 = sameCol ? a.x + layout.nodeW : a.x + layout.nodeW;
                const y1 = a.y + layout.nodeH / 2;
                const x2 = sameCol ? b.x + layout.nodeW : b.x;
                const y2 = b.y + layout.nodeH / 2;
                const cx1 = sameCol ? x1 + 30 : x1 + (x2 - x1) * 0.5;
                const cx2 = sameCol ? x2 + 30 : x2 - (x2 - x1) * 0.5;

                return (
                  <path
                    key={`${e.from}-${e.to}-${e.kind}-${i}`}
                    d={`M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={EDGE_COLORS[e.kind].stroke}
                    strokeWidth="1.8"
                    strokeOpacity="0.85"
                    markerEnd={`url(#arrow-${e.kind})`}
                  />
                );
              })}
            </svg>

            {/* Clickable Layer Nodes */}
            {nodes.map((n) => {
              const p = layout.pos.get(n.index);
              if (!p) return null;
              return (
                <button
                  key={n.index}
                  type="button"
                  onClick={() => void handleSelectNode(n.index)}
                  title={`Click to select #${n.index} "${n.name}" in AE`}
                  style={{
                    left: p.x,
                    top: p.y,
                    width: layout.nodeW,
                    height: layout.nodeH,
                  }}
                  className={`absolute rounded-lg px-2 border text-left flex items-center gap-1.5 transition-all ${
                    n.selected
                      ? 'bg-[#1F2A3A] border-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.35)]'
                      : 'bg-[#181B22] border-white/[0.1] hover:border-sky-400/60'
                  } ${!n.enabled ? 'opacity-55' : ''}`}
                >
                  <span className={`text-[7.5px] font-mono px-1 py-[1px] rounded shrink-0 ${TYPE_BADGE[n.type] || TYPE_BADGE.AV}`}>
                    {n.type}
                  </span>
                  <span className="text-[10px] font-medium text-slate-100 truncate">
                    #{n.index} {n.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <p className="text-[9.5px] text-slate-500 text-center">
        Click any node to select that layer directly in After Effects.
      </p>
    </div>
  );
};
