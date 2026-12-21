/// <reference types="vite/client" />
import manifest from '../../fractal.manifest.json';

export type Setup = 'A' | 'B';
export type SliceId = string;
export type SlicePreferences = Record<SliceId, boolean>;
export interface SliceSpec {
  owner: string;
  label: string;
  hint: string;
  group: string;
  defaultOn: boolean;
  requires?: string;
  setupB?: boolean;
  launchMode?: boolean;
}
export const slices: Record<SliceId, SliceSpec> = { ...manifest.slices };
export const features = import.meta.glob<SliceSpec & {id:string}>('../features/*/feature.manifest.json', {
  import: 'default', eager: true,
});
for (const spec of Object.values(features)) {
  if (Object.hasOwn(slices, spec.id)) throw Error('Duplicate feature ' + spec.id);
  slices[spec.id] = spec;
}
export const sliceIds = Object.keys(slices);
// A run chooses its mode at launch. Discard legacy mode preferences from both setups.
export const switchIds = sliceIds.filter(id => !slices[id]!.launchMode);

export function setupDefaults(slot: Setup): SlicePreferences {
  const prefs: SlicePreferences = {};
  for (const id of switchIds) {
    const spec = slices[id]!;
    if (slot === 'B' && spec.setupB !== undefined) prefs[id] = spec.setupB;
  }
  return prefs;
}

export function sanitizeSlices(input?: SlicePreferences): SlicePreferences {
  const clean: SlicePreferences = {};
  for (const id of switchIds) {
    const value = input?.[id];
    if (typeof value === 'boolean') clean[id] = value;
  }
  return clean;
}

export function slicePreference(prefs: SlicePreferences | undefined, id: SliceId): boolean {
  if (slices[id]?.launchMode) return true;
  return prefs?.[id] ?? slices[id]?.defaultOn ?? false;
}

export function sliceAvailable(prefs: SlicePreferences | undefined, id: SliceId): boolean {
  const parent = slices[id]?.requires;
  return !parent || sliceEnabled(prefs, parent);
}

export function sliceEnabled(prefs: SlicePreferences | undefined, id: SliceId): boolean {
  return slicePreference(prefs, id) && sliceAvailable(prefs, id);
}
