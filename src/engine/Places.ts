// Biome names as the player reads them.

/** 'cherry_grove' → 'Cherry Grove' (the English source, see i18n). */
export function placeName(label: string): string {
  return label.replace(/_/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
}
