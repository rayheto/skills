export const DEFAULT_DRAWER_WIDTH = 396;
export const MIN_DRAWER_WIDTH = 320;
const MAX_ABSOLUTE_DRAWER_WIDTH = 760;
const MIN_CANVAS_WIDTH = 380;

export interface DrawerWidthBounds {
  min: number;
  max: number;
}

export function getDrawerWidthBounds(viewportWidth: number): DrawerWidthBounds {
  const safeVw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1440;
  const hardMax = Math.min(
    MAX_ABSOLUTE_DRAWER_WIDTH,
    Math.floor(safeVw * 0.62),
    safeVw - MIN_CANVAS_WIDTH,
  );
  const max = Math.max(MIN_DRAWER_WIDTH, hardMax);
  const min = Math.min(MIN_DRAWER_WIDTH, max);
  return { min, max };
}

export function clampDrawerWidth(width: number, viewportWidth: number): number {
  const { min, max } = getDrawerWidthBounds(viewportWidth);
  const rounded = Math.round(width);
  return Math.max(min, Math.min(max, rounded));
}

export function getReadingDrawerWidth(viewportWidth: number): number {
  const { min, max } = getDrawerWidthBounds(viewportWidth);
  const ideal = Math.round(Math.min(640, viewportWidth * 0.48));
  return Math.max(min, Math.min(max, Math.max(ideal, DEFAULT_DRAWER_WIDTH + 140)));
}

export function loadSavedDrawerWidth(storageKey = 'workbench.precision.drawerWidth.v1'): number | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 240 || parsed > 1200) return null;
    return Math.round(parsed);
  } catch {
    return null;
  }
}

export function saveDrawerWidth(width: number, storageKey = 'workbench.precision.drawerWidth.v1'): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(storageKey, String(Math.round(width)));
    return true;
  } catch {
    return false;
  }
}
