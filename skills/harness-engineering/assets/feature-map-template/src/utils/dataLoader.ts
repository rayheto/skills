import featureMapRaw from '../data/feature-map.json';
import type {
  ArchitectureDocument,
  DecisionsDocument,
  DesignAssetsDocument,
  FeatureMapDocument,
  HarnessAuditDocument,
} from '../types/feature-map';

const optionalAudits = import.meta.glob('../data/harness-audit.json', {
  eager: true,
  import: 'default',
});
const optionalArch = import.meta.glob('../data/architecture.json', {
  eager: true,
  import: 'default',
});
const optionalDecisions = import.meta.glob('../data/decisions.json', {
  eager: true,
  import: 'default',
});
const optionalDesignAssets = import.meta.glob('../data/design-assets.json', {
  eager: true,
  import: 'default',
});

function firstModule<T>(record: Record<string, unknown>): T | null {
  const vals = Object.values(record);
  if (vals.length === 0 || !vals[0] || typeof vals[0] !== 'object') return null;
  return vals[0] as T;
}

export const featureMapData = featureMapRaw as FeatureMapDocument;
export const harnessAuditData = firstModule<HarnessAuditDocument>(optionalAudits);
export const architectureData = firstModule<ArchitectureDocument>(optionalArch);
export const decisionsData = firstModule<DecisionsDocument>(optionalDecisions);
export const designAssetsData = firstModule<DesignAssetsDocument>(optionalDesignAssets);
