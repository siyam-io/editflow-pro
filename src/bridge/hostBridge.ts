import {
  evalExtendScript,
  getExtensionPath,
  getHostEnvironment,
  isCepEnvironment,
  serializeForExtendScript,
} from '@/bridge/CSInterface';
import { mockHost } from '@/bridge/mockHost';
import type {
  AnchorPointParams,
  BouncrParams,
  HostAppId,
  HostContextInfo,
  HostResponse,
  InspectorUpdateParams,
  LayerGraphData,
  LayerInspectionData,
  MotionRecipeParams,
  NumberCounterParams,
  QuickEffectParams,
  ShapeParams,
  TaperParams,
  TextExploderParams,
  TextGradientParams,
  TextPresetParams,
} from '@/types/plugin';

let hostLoaded = false;

function detectHostId(): HostAppId {
  if (!isCepEnvironment()) return 'MOCK';
  const env = getHostEnvironment();
  if (env?.appName === 'AEFT' || env?.appId === 'AEFT') return 'AEFT';
  if (env?.appName === 'PPRO' || env?.appId === 'PPRO') return 'PPRO';
  return 'MOCK';
}

function toPosix(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '');
}

async function ensureHostLoaded(hostId: HostAppId): Promise<void> {
  if (hostLoaded || hostId === 'MOCK') return;
  const extPath = toPosix(getExtensionPath());
  if (!extPath) return;

  const target = hostId === 'PPRO' ? 'premiere.jsx' : 'aftereffects.jsx';
  const json2Path = `${extPath}/host/json2.jsx`;
  const enginePath = `${extPath}/host/${target}`;

  const loader = [
    '(function(){',
    '  try {',
    `    var j = new File("${json2Path}");`,
    '    if (j.exists) { $.evalFile(j); }',
    `    var s = new File("${enginePath}");`,
    '    if (!s.exists) { return "MISSING:" + s.fsName; }',
    '    $.evalFile(s);',
    '    return (typeof $.global.EditFlow === "object" && typeof $.global.EditFlow.explodeText === "function") ? "OK" : "NO_EXPORT";',
    '  } catch (e) {',
    '    return "ERR:" + e.toString();',
    '  }',
    '})()',
  ].join('');

  const res = await evalExtendScript(loader);
  if (res === 'OK') {
    hostLoaded = true;
    return;
  }
  throw new Error(`Host loader failed (${res}).`);
}

/**
 * Generic ExtendScript caller.
 * Any future module calls `callHost('yourActionName', params)` — no boilerplate needed.
 */
export async function callHost<T = unknown>(
  fnName: string,
  payload?: unknown,
  fallback?: () => Promise<HostResponse<T>>
): Promise<HostResponse<T>> {
  const hostId = detectHostId();
  if (hostId === 'MOCK') {
    return fallback
      ? fallback()
      : { ok: false, host: 'MOCK', action: fnName, message: `No mock handler for ${fnName}` };
  }

  try {
    await ensureHostLoaded(hostId);
    const encoded = payload !== undefined ? `'${serializeForExtendScript(payload)}'` : "''";
    const script = [
      '(function(){',
      '  try {',
      '    var _ef = $.global.EditFlow;',
      `    if (typeof _ef === "undefined" || typeof _ef.${fnName} !== "function") {`,
      `      return $.global.JSON.stringify({ ok: false, host: "${hostId}", action: "${fnName}", message: "EditFlow.${fnName} not found." });`,
      '    }',
      `    return _ef.${fnName}(${encoded});`,
      '  } catch (e) {',
      `    return JSON.stringify({ ok: false, host: "${hostId}", action: "${fnName}", message: "JSX error: " + String(e) });`,
      '  }',
      '})()',
    ].join('');

    const raw = await evalExtendScript(script);
    const parsed = JSON.parse(raw) as Partial<HostResponse<T>>;
    return {
      ok: Boolean(parsed.ok),
      host: parsed.host ?? hostId,
      action: parsed.action ?? fnName,
      message: parsed.message ?? (parsed.ok ? 'Done.' : 'Failed.'),
      data: parsed.data,
      error: parsed.error,
    };
  } catch (err) {
    hostLoaded = false;
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, host: hostId, action: fnName, message: msg, error: msg };
  }
}

export const hostBridge = {
  getHostId: detectHostId,

  async getContext(): Promise<HostContextInfo> {
    const hostId = detectHostId();
    if (hostId === 'MOCK') return mockHost.getContext();
    const res = await callHost<HostContextInfo>('getHostContext');
    if (res.ok && res.data) {
      return { ...res.data, host: hostId, isMock: false };
    }
    return {
      host: hostId,
      appVersion: getHostEnvironment()?.appVersion ?? '2026',
      isMock: false,
      activeCompName: 'No active comp',
      selectedLayerCount: 0,
    };
  },

  explodeText(params: TextExploderParams): Promise<HostResponse> {
    return callHost('explodeText', params, () => mockHost.explodeText(params));
  },

  applyTextPreset(params: TextPresetParams): Promise<HostResponse> {
    return callHost('applyTextPreset', params, () => mockHost.applyTextPreset(params));
  },

  setAnchorPoint(params: AnchorPointParams): Promise<HostResponse> {
    return callHost('setAnchorPoint', params, () => mockHost.setAnchorPoint(params));
  },

  createNull(parentSelected = true): Promise<HostResponse> {
    return callHost('createNull', { parentSelected }, () => mockHost.createNull(parentSelected));
  },

  createAdjustmentLayer(): Promise<HostResponse> {
    return callHost('createAdjustmentLayer', {}, () => mockHost.createAdjustmentLayer());
  },

  createCamera(): Promise<HostResponse> {
    return callHost('createCamera', {}, () => mockHost.createCamera());
  },

  createSolid(color = '#000000'): Promise<HostResponse> {
    return callHost('createSolid', { color }, () => mockHost.createSolid(color));
  },

  organizeFiles(): Promise<HostResponse> {
    return callHost('organizeFiles', {}, () => mockHost.organizeFiles());
  },

  trimToLayerBelow(): Promise<HostResponse> {
    return callHost('trimToLayerBelow', {}, () => mockHost.trimToLayerBelow());
  },

  applyBouncr(params: BouncrParams): Promise<HostResponse> {
    return callHost('applyBouncr', params, () => mockHost.applyBouncr(params));
  },

  applyTaper(params: TaperParams): Promise<HostResponse> {
    return callHost('applyTaper', params, () => mockHost.applyTaper(params));
  },

  importSrt(): Promise<HostResponse> {
    return callHost('importSrt', {}, () => mockHost.importSrt());
  },

  createShape(params: ShapeParams): Promise<HostResponse> {
    return callHost('createShape', params, () => mockHost.createShape(params));
  },

  applyQuickEffect(params: QuickEffectParams): Promise<HostResponse> {
    return callHost('applyQuickEffect', params, () => mockHost.applyQuickEffect(params));
  },

  applyTextGradient(params: TextGradientParams): Promise<HostResponse> {
    return callHost('applyTextGradient', params, () => mockHost.applyTextGradient(params));
  },

  inspectSelectedLayer(): Promise<HostResponse<LayerInspectionData>> {
    return callHost('inspectSelectedLayer', {}, () => mockHost.inspectSelectedLayer());
  },

  updateLayerProperty(params: InspectorUpdateParams): Promise<HostResponse> {
    return callHost('updateLayerProperty', params, () => mockHost.updateLayerProperty(params));
  },

  getLayerGraph(): Promise<HostResponse<LayerGraphData>> {
    return callHost('getLayerGraph', {}, () => mockHost.getLayerGraph());
  },

  selectLayerByIndex(index: number): Promise<HostResponse> {
    return callHost('selectLayerByIndex', { index }, () => mockHost.selectLayerByIndex(index));
  },

  applyNumberCounter(params: NumberCounterParams): Promise<HostResponse> {
    return callHost('applyNumberCounter', params, () => mockHost.applyNumberCounter(params));
  },

  runMotionRecipe(params: MotionRecipeParams): Promise<HostResponse> {
    return callHost('runMotionRecipe', params, () => mockHost.runMotionRecipe(params));
  },
};
