import type { FeatureItem } from '../types/feature-map';

export function computeInitialPositions(
  features: FeatureItem[],
): Record<string, { x: number; y: number }> {
  return Object.fromEntries(
    features.map((f, idx) => {
      const hasPos =
        f.position &&
        typeof f.position.x === 'number' &&
        typeof f.position.y === 'number';
      if (hasPos) {
        return [f.id, { x: Math.round(f.position.x * 1.08), y: Math.round(f.position.y * 1.22) }];
      }
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      return [f.id, { x: 24 + col * 430, y: 48 + row * 460 }];
    }),
  );
}
