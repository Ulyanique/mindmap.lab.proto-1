export interface View {
  x: number;
  y: number;
  k: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Calculate the transform that fits diagram bounds inside the current viewport. */
export function fitView(
  bounds: Bounds,
  viewport: Size,
  padding = 64,
  minZoom = 0.15,
  maxZoom = 1.2,
): View {
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const zoom = clamp(
    Math.min((viewport.width - padding * 2) / width, (viewport.height - padding * 2) / height),
    minZoom,
    maxZoom,
  );
  return {
    k: zoom,
    x: viewport.width / 2 - (bounds.minX + width / 2) * zoom,
    y: viewport.height / 2 - (bounds.minY + height / 2) * zoom,
  };
}

/** Zoom around a screen-local point, preserving the world point beneath it. */
export function zoomViewAt(view: View, factor: number, point: Point, minZoom = 0.1, maxZoom = 3): View {
  const k = clamp(view.k * factor, minZoom, maxZoom);
  const ratio = k / view.k;
  return {
    k,
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
  };
}

export function screenToWorld(point: Point, view: View): Point {
  return { x: (point.x - view.x) / view.k, y: (point.y - view.y) / view.k };
}

/** Keep a world anchor under the moving center during a two-pointer pinch. */
export function pinchView(start: View, worldAnchor: Point, center: Point, scale: number): View {
  const k = clamp(start.k * scale, 0.1, 3);
  return { k, x: center.x - worldAnchor.x * k, y: center.y - worldAnchor.y * k };
}
