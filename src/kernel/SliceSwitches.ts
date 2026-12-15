import manifest from '../../fractal.manifest.json';

export type SliceId = keyof typeof manifest.slices;
export type SlicePreferences = Partial<Record<SliceId, boolean>>;
export const sliceIds = Object.keys(manifest.slices) as SliceId[];
export const slices = manifest.slices;

export function sanitizeSlices(input?: SlicePreferences): SlicePreferences {
  const clean: SlicePreferences = {};
  for (const id of sliceIds) {
    const value = input?.[id];
    if (typeof value === 'boolean') clean[id] = value;
  }
  return clean;
}

export function slicePreference(prefs: SlicePreferences | undefined, id: SliceId): boolean {
  return prefs?.[id] ?? slices[id].defaultOn;
}

// Dependencies suspend the effect without erasing the player's choice.
export function sliceAvailable(prefs: SlicePreferences | undefined, id: SliceId): boolean {
  const spec = slices[id];
  return !('requires' in spec) || sliceEnabled(prefs, spec.requires as SliceId);
}

export function sliceEnabled(prefs: SlicePreferences | undefined, id: SliceId): boolean {
  return slicePreference(prefs, id) && sliceAvailable(prefs, id);
}
