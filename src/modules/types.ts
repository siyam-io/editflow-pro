import type React from 'react';
import type { HostResponse } from '@/types/plugin';

export interface ModuleProps {
  busyAction: string | null;
  runAction: (key: string, fn: () => Promise<HostResponse>) => Promise<void>;
}

/**
 * Contract for every plug-and-play module in EditFlow.
 * To add a new feature later:
 *   1. Create `src/modules/<feature-id>/<Feature>Module.tsx`
 *   2. Register it in `src/modules/registry.ts`
 *   3. Add the matching `EF.<action>` function in `host/aftereffects.jsx`
 */
export interface PluginModule {
  id: string;
  title: string;
  shortLabel: string;
  category: 'text' | 'animation' | 'layer' | 'utility';
  /** When true, module only shows in its own nav tab (hidden from "All"). */
  hideInAll?: boolean;
  component: React.FC<ModuleProps>;
}
