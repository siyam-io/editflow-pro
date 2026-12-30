import type { PluginModule } from '@/modules/types';
import { TextExploderModule } from '@/modules/text-exploder/TextExploderModule';
import { TextPresetsModule } from '@/modules/text-presets/TextPresetsModule';
import { AnchorPointModule } from '@/modules/anchor-point/AnchorPointModule';
import { LayerToolsModule } from '@/modules/layer-tools/LayerToolsModule';
import { BouncrModule } from '@/modules/bouncr/BouncrModule';
import { TaperControlModule } from '@/modules/taper-control/TaperControlModule';
import { SrtCaptionsModule } from '@/modules/srt-captions/SrtCaptionsModule';
import { ShapesModule } from '@/modules/shapes/ShapesModule';
import { EffectsModule } from '@/modules/effects/EffectsModule';
import { TextGradientModule } from '@/modules/text-gradient/TextGradientModule';
import { InspectorModule } from '@/modules/inspector/InspectorModule';
import { LayerGraphModule } from '@/modules/layer-graph/LayerGraphModule';
import { NumberCounterModule } from '@/modules/number-counter/NumberCounterModule';
import { MotionRecipeModule } from '@/modules/motion-recipe/MotionRecipeModule';

/**
 * Central Plugin Module Registry.
 * Add any future tool here — the UI updates automatically.
 */
export const PLUGIN_MODULES: PluginModule[] = [
  {
    id: 'text-exploder',
    title: 'TextExploder',
    shortLabel: 'Exploder',
    category: 'text',
    component: TextExploderModule,
  },
  {
    id: 'text-presets',
    title: 'Text Preset Panel',
    shortLabel: 'Presets',
    category: 'animation',
    component: TextPresetsModule,
  },
  {
    id: 'text-gradient',
    title: 'Text Gradient',
    shortLabel: 'Gradient',
    category: 'text',
    component: TextGradientModule,
  },
  {
    id: 'bouncr',
    title: 'BOUNCr 1.1',
    shortLabel: 'Bounce',
    category: 'animation',
    component: BouncrModule,
  },
  {
    id: 'anchor-point',
    title: 'Anchor Point',
    shortLabel: 'Anchor',
    category: 'layer',
    component: AnchorPointModule,
  },
  {
    id: 'layer-tools',
    title: 'Layer Tools',
    shortLabel: 'Layers',
    category: 'layer',
    component: LayerToolsModule,
  },
  {
    id: 'quick-shapes',
    title: 'Quick Shapes',
    shortLabel: 'Shapes',
    category: 'layer',
    component: ShapesModule,
  },
  {
    id: 'effects',
    title: 'Effects',
    shortLabel: 'Effects',
    category: 'animation',
    component: EffectsModule,
  },
  {
    id: 'taper-control',
    title: 'Taper Control',
    shortLabel: 'Taper',
    category: 'layer',
    component: TaperControlModule,
  },
  {
    id: 'srt-captions',
    title: 'SRT Captions',
    shortLabel: 'SRT',
    category: 'text',
    component: SrtCaptionsModule,
  },
  {
    id: 'motion-recipe',
    title: 'Motion Recipe',
    shortLabel: 'Recipe',
    category: 'animation',
    component: MotionRecipeModule,
  },
  {
    id: 'number-counter',
    title: 'Number Counter',
    shortLabel: 'Counter',
    category: 'animation',
    component: NumberCounterModule,
  },
  {
    id: 'inspector',
    title: 'Layer Inspector',
    shortLabel: 'Inspector',
    category: 'utility',
    hideInAll: true,
    component: InspectorModule,
  },
  {
    id: 'layer-graph',
    title: 'Layer Graph',
    shortLabel: 'Graph',
    category: 'utility',
    hideInAll: true,
    component: LayerGraphModule,
  },
];
