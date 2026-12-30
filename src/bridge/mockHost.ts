import type {
  AnchorPointParams,
  BouncrParams,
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

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

export const mockHost = {
  async getContext(): Promise<HostContextInfo> {
    await delay(40);
    return {
      host: 'MOCK',
      appVersion: 'Preview',
      isMock: true,
      activeCompName: 'Demo Comp',
      selectedLayerCount: 1,
    };
  },

  async explodeText(params: TextExploderParams): Promise<HostResponse> {
    await delay(100);
    return {
      ok: true,
      host: 'MOCK',
      action: 'explodeText',
      message: `Mock: Split text into ${params.splitInto} (${params.layerOrder}).`,
    };
  },

  async applyTextPreset(params: TextPresetParams): Promise<HostResponse> {
    await delay(90);
    return {
      ok: true,
      host: 'MOCK',
      action: 'applyTextPreset',
      message: `Mock: Applied "${params.presetId}" preset (${params.durationSec}s).`,
    };
  },

  async setAnchorPoint(params: AnchorPointParams): Promise<HostResponse> {
    await delay(60);
    const label = params.centerInComp
      ? 'COMP CENTER'
      : (params.preset ? params.preset.replace('-', ' ').toUpperCase() : `${Math.round((params.normX ?? 0.5) * 100)}%, ${Math.round((params.normY ?? 0.5) * 100)}%`);
    return {
      ok: true,
      host: 'MOCK',
      action: 'setAnchorPoint',
      message: `Mock: Anchor set to ${label}.`,
    };
  },

  async createNull(parentSelected = true): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'createNull',
      message: parentSelected ? 'Mock: Created Null & parented selected layer(s).' : 'Mock: Created Null layer.',
    };
  },

  async createAdjustmentLayer(): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'createAdjustmentLayer',
      message: 'Mock: Created Adjustment Layer.',
    };
  },

  async createCamera(): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'createCamera',
      message: 'Mock: Created Camera 1.',
    };
  },

  async createSolid(color = '#000000'): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'createSolid',
      message: `Mock: Created Solid (${color.toUpperCase()}).`,
    };
  },

  async organizeFiles(): Promise<HostResponse> {
    await delay(80);
    return {
      ok: true,
      host: 'MOCK',
      action: 'organizeFiles',
      message: 'Mock: Organized project items into folders.',
    };
  },

  async trimToLayerBelow(): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'trimToLayerBelow',
      message: 'Mock: Trimmed selected layer to layer below.',
    };
  },

  async applyBouncr(params: BouncrParams): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'applyBouncr',
      message: `Mock: Applied ${params.expression} to ${params.property}.`,
    };
  },

  async applyTaper(params: TaperParams): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'applyTaper',
      message: `Mock: Taper set (${params.startLength} / ${params.endLength}).`,
    };
  },

  async importSrt(): Promise<HostResponse> {
    await delay(80);
    return {
      ok: true,
      host: 'MOCK',
      action: 'importSrt',
      message: 'Mock: Imported SRT captions onto timeline.',
    };
  },

  async createShape(params: ShapeParams): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'createShape',
      message: `Mock: Created "${params.shapeType}" shape (${params.color.toUpperCase()}).`,
    };
  },

  async applyQuickEffect(params: QuickEffectParams): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'applyQuickEffect',
      message: `Mock: Applied "${params.effectId}" effect.`,
    };
  },

  async applyTextGradient(params: TextGradientParams): Promise<HostResponse> {
    await delay(60);
    return {
      ok: true,
      host: 'MOCK',
      action: 'applyTextGradient',
      message: `Mock: Applied ${params.useThreeColors ? '3-color' : '2-color'} gradient (${params.direction}).`,
    };
  },

  async inspectSelectedLayer(): Promise<HostResponse<LayerInspectionData>> {
    return {
      ok: true,
      host: 'MOCK',
      action: 'inspectSelectedLayer',
      message: 'Mock: Loaded demo layer.',
      data: {
        hasLayer: true,
        index: 1,
        name: 'PAYS YOU',
        type: 'TextLayer',
        enabled: true,
        inPoint: 0,
        outPoint: 3.5,
        parentName: null,
        transform: { posX: 540, posY: 960, opacity: 100, scaleX: 100, scaleY: 100, rotation: 0 },
        text: { content: 'PAYS YOU', font: 'GilmerHeavy', fontSize: 120, tracking: 0, fillColor: '#4ADE80' },
        effects: [
          {
            index: 1,
            name: 'Gradient Ramp',
            matchName: 'ADBE Ramp',
            enabled: true,
            params: [
              { index: 2, name: 'Start Color', kind: 'color', value: '#4ADE80' },
              { index: 4, name: 'End Color', kind: 'color', value: '#15803D' },
            ],
          },
        ],
        animators: [{ index: 1, name: 'EF_SlideRL', enabled: true }],
        masks: [],
        shapeStyles: [],
      },
    };
  },

  async updateLayerProperty(params: InspectorUpdateParams): Promise<HostResponse> {
    await delay(50);
    return {
      ok: true,
      host: 'MOCK',
      action: 'updateLayerProperty',
      message: `Mock: ${params.action} applied.`,
    };
  },

  async getLayerGraph(): Promise<HostResponse<LayerGraphData>> {
    return {
      ok: true,
      host: 'MOCK',
      action: 'getLayerGraph',
      message: 'Mock: 2 connections.',
      data: {
        compName: 'alpha',
        nodes: [
          { index: 1, name: 'Null Ctrl', type: 'Null', selected: false, enabled: true },
          { index: 2, name: 'Shape Layer 18', type: 'Shape', selected: false, enabled: true },
          { index: 3, name: 'Money_Red_Glow', type: 'Shape', selected: true, enabled: true },
          { index: 4, name: 'Money_BigBox_Matte', type: 'Shape', selected: false, enabled: false },
        ],
        edges: [
          { from: 2, to: 1, kind: 'parent' },
          { from: 3, to: 4, kind: 'matte' },
        ],
      },
    };
  },

  async selectLayerByIndex(index: number): Promise<HostResponse> {
    return {
      ok: true,
      host: 'MOCK',
      action: 'selectLayerByIndex',
      message: `Mock: Selected layer #${index}.`,
    };
  },

  async applyNumberCounter(params: NumberCounterParams): Promise<HostResponse> {
    await delay(80);
    const durLabel = params.durationMode === 'layer' ? 'full layer duration' : `${params.durationSec}s`;
    return {
      ok: true,
      host: 'MOCK',
      action: 'applyNumberCounter',
      message: `Mock: Animated ${params.prefix}${params.startValue}${params.suffix} → ${params.prefix}${params.endValue}${params.suffix} (${durLabel}).`,
    };
  },

  async runMotionRecipe(params: MotionRecipeParams): Promise<HostResponse> {
    await delay(100);
    return {
      ok: true,
      host: 'MOCK',
      action: 'runMotionRecipe',
      message: `Mock: Built "${params.recipe.type}" animation (${params.recipe.duration ?? 2.5}s).`,
    };
  },
};
