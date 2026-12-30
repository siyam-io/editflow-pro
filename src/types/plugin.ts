export type HostAppId = 'AEFT' | 'PPRO' | 'MOCK';

export interface HostResponse<T = unknown> {
  ok: boolean;
  host: HostAppId;
  action: string;
  message: string;
  data?: T;
  error?: string;
}

export interface HostContextInfo {
  host: HostAppId;
  appVersion: string;
  isMock: boolean;
  activeCompName: string;
  selectedLayerCount: number;
}

/* ── Module 1: Text Exploder ── */
export type TextExplodeMode = 'words' | 'lines' | 'characters';
export type LayerOrderMode = 'bottom-to-top' | 'top-to-bottom';

export interface TextExploderParams {
  splitInto: TextExplodeMode;
  deleteOriginal: boolean;
  rtlText: boolean;
  layerOrder: LayerOrderMode;
}

/* ── Module 2: Text Preset Panel ── */
export type TextPresetId =
  | 'one-by-one'
  | 'bounce-vertical'
  | 'chars-up'
  | 'chars-left'
  | 'flash'
  | 'words-up'
  | 'words-left';

export interface TextPresetParams {
  presetId: TextPresetId;
  durationSec: number;
}

/* ── Module 3: Anchor Point ── */
export type AnchorPreset =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface AnchorPointParams {
  preset?: AnchorPreset;
  normX?: number;
  normY?: number;
  includeMasks?: boolean;
  centerInComp?: boolean;
}

/* ── Module 5: BOUNCr ── */
export type BounceProperty = 'scale' | 'position' | 'rotation' | 'opacity' | 'selected';
export type BounceExpression = 'overshoot-plus' | 'overshoot' | 'bounce-back' | 'springy';

export interface BouncrParams {
  property: BounceProperty;
  expression: BounceExpression;
}

/* ── Module 6: Taper Control ── */
export interface TaperParams {
  startLength: number;
  endLength: number;
}

/* ── Module 8: Quick Shape Layers ── */
export type ShapePresetId =
  | 'pill'
  | 'rect'
  | 'circle'
  | 'glow-circle'
  | 'ring'
  | 'line'
  | 'triangle';

export interface ShapeParams {
  shapeType: ShapePresetId;
  color: string;
}

/* ── Module 9: Quick Effects (Scalable list) ── */
export type QuickEffectId = 'deep-glow' | 'cc-vignette' | 'black-and-white';

export interface QuickEffectParams {
  effectId: QuickEffectId;
}

/* ── Module 10: Text Gradient Studio ── */
export type GradientDirection = 'top-bottom' | 'left-right' | 'diagonal' | 'radial';

export interface TextGradientParams {
  color1: string;
  color2: string;
  color3: string;
  useThreeColors: boolean;
  direction: GradientDirection;
  crispEdge: boolean;
  softGlow: boolean;
  glowPercent?: number;
  dropShadow: boolean;
}

/* ── Module 11: Layer Inspector Pro ── */
export interface InspectorEffectParam {
  index: number;
  name: string;
  kind: 'number' | 'color';
  value: number | string;
}

export interface InspectorShapeStyle {
  kind: 'fill' | 'stroke';
  name: string;
  path: number[];
  color: string;
  opacity?: number;
  width?: number;
}

export interface LayerInspectionData {
  hasLayer: boolean;
  index?: number;
  id?: number;
  name?: string;
  type?: 'TextLayer' | 'ShapeLayer' | 'AVLayer';
  enabled?: boolean;
  inPoint?: number;
  outPoint?: number;
  parentName?: string | null;
  transform?: {
    posX: number;
    posY: number;
    opacity: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
  };
  text?: {
    content: string;
    font: string;
    fontSize: number;
    tracking: number;
    fillColor: string;
  } | null;
  shapeStyles?: InspectorShapeStyle[];
  effects?: Array<{
    index: number;
    name: string;
    matchName: string;
    enabled: boolean;
    params?: InspectorEffectParam[];
  }>;
  animators?: Array<{
    index: number;
    name: string;
    enabled: boolean;
  }>;
  masks?: Array<{
    index: number;
    name: string;
    inverted: boolean;
  }>;
}

export interface InspectorUpdateParams {
  action:
    | 'set-enabled'
    | 'set-pos-x'
    | 'set-pos-y'
    | 'set-opacity'
    | 'set-scale'
    | 'set-rotation'
    | 'set-text-content'
    | 'set-text-color'
    | 'set-text-size'
    | 'set-text-tracking'
    | 'set-shape-color'
    | 'set-shape-opacity'
    | 'set-shape-width'
    | 'set-effect-param'
    | 'toggle-effect'
    | 'remove-effect'
    | 'toggle-animator'
    | 'remove-animator'
    | 'toggle-mask-inverted';
  index?: number;
  paramIndex?: number;
  path?: number[];
  value?: string | number | boolean;
}

/* ── Module 12: Layer Graph ── */
export type GraphEdgeKind = 'parent' | 'matte' | 'expr';

export interface GraphNode {
  index: number;
  name: string;
  type: string;
  selected: boolean;
  enabled: boolean;
}

export interface GraphEdge {
  from: number;
  to: number;
  kind: GraphEdgeKind;
}

export interface LayerGraphData {
  compName: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/* ── Module 13: Number Counter Animation ── */
export type CounterDurationMode = 'layer' | 'custom';
export type CounterEasing = 'ease-out' | 'ease-in-out' | 'linear';

export interface NumberCounterParams {
  startValue: number;
  endValue: number;
  durationMode: CounterDurationMode;
  durationSec: number;
  decimals: number;
  useCommas: boolean;
  prefix: string;
  suffix: string;
  easing: CounterEasing;
}

/* ── Module 14: Motion Recipe (Code / JSON -> AE Animation) ── */
export type MotionRecipeType =
  | 'stat-card'
  | 'bullet-list'
  | 'highlight-box'
  | 'progress-bar'
  | 'chapter-title';

export interface MotionRecipePayload {
  type: MotionRecipeType;
  title?: string;
  kicker?: string;
  label?: string;
  text?: string;
  items?: string[];
  color?: string;
  bgColor?: string;
  textColor?: string;
  duration?: number;
  from?: number;
  to?: number;
  prefix?: string;
  suffix?: string;
  percent?: number;
}

export interface MotionRecipeParams {
  recipe: MotionRecipePayload;
}
