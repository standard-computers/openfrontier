// Zoom level that makes the whole map fit inside the map window.
//
// The map window opens with this so the entire world is visible at once,
// instead of a 100% crop of the top-left corner.

export const MAP_FIT_PADDING = 8;

export const getFitZoom = (
  viewportWidth: number,
  viewportHeight: number,
  contentWidth: number,
  contentHeight: number,
  minZoom = 0.25,
  maxZoom = 12,
  padding = MAP_FIT_PADDING
): number => {
  const clamp = (z: number) => Math.min(maxZoom, Math.max(minZoom, z));
  if (!(viewportWidth > 0) || !(viewportHeight > 0)) return clamp(1);
  if (!(contentWidth > 0) || !(contentHeight > 0)) return clamp(1);

  const usableWidth = viewportWidth - padding * 2;
  const usableHeight = viewportHeight - padding * 2;
  if (!(usableWidth > 0) || !(usableHeight > 0)) return clamp(minZoom);

  const zoom = Math.min(usableWidth / contentWidth, usableHeight / contentHeight);
  if (!Number.isFinite(zoom) || zoom <= 0) return clamp(minZoom);
  return clamp(zoom);
};
