import { useRef, useState, type MutableRefObject, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { LayoutMode, Side } from "../../types";
import type { Layout, LNode } from "../../lib/layout";
import { pinchView, screenToWorld, type Point, type View } from "./viewport";

export type DropMode = "child" | "before" | "after";
export interface DropTarget {
  id: string;
  mode: DropMode;
  side?: Side;
}
export interface CanvasDrag {
  id: string;
  wx: number;
  wy: number;
  ox: number;
  oy: number;
  target: DropTarget | null;
}

type Gesture =
  | { type: "pan"; sx: number; sy: number; vx: number; vy: number }
  | { type: "node"; id: string; sx: number; sy: number; moved: boolean; ox: number; oy: number }
  | { type: "pinch"; ids: [number, number]; startView: View; anchor: Point; distance: number }
  | null;

interface Options {
  containerRef: RefObject<HTMLDivElement | null>;
  layout: Layout;
  layoutMode: LayoutMode;
  viewRef: MutableRefObject<View>;
  setView(view: View): void;
  onManualInteraction(): void;
  onSelect(id: string): void;
  onMove(id: string, target: DropTarget): void;
}

export interface CanvasGestureHandlers {
  drag: CanvasDrag | null;
  isUnder(id: string, ancestor: string): boolean;
  onPointerDown(event: ReactPointerEvent<HTMLDivElement>): void;
  onPointerMove(event: ReactPointerEvent<HTMLDivElement>): void;
  onPointerUp(event: ReactPointerEvent<HTMLDivElement>): void;
  onPointerCancel(event: ReactPointerEvent<HTMLDivElement>): void;
}

/** Owns pointer capture, touch pinch/pan, and node drag/drop interaction state. */
export function useCanvasGestures({
  containerRef,
  layout,
  layoutMode,
  viewRef,
  setView,
  onManualInteraction,
  onSelect,
  onMove,
}: Options): CanvasGestureHandlers {
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const [drag, setDragState] = useState<CanvasDrag | null>(null);
  const dragRef = useRef<CanvasDrag | null>(null);
  const setDrag = (value: CanvasDrag | null) => {
    dragRef.current = value;
    setDragState(value);
  };
  const activePointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture>(null);

  const isUnder = (id: string, ancestor: string) => {
    const nodes = layoutRef.current.nodes;
    let current: LNode | undefined = nodes[id];
    while (current) {
      if (current.id === ancestor) return true;
      current = current.parent ? nodes[current.parent] : undefined;
    }
    return false;
  };

  const findTarget = (wx: number, wy: number, dragId: string): DropTarget | null => {
    const currentLayout = layoutRef.current;
    for (const id of currentLayout.order) {
      if (isUnder(id, dragId)) continue;
      const node = currentLayout.nodes[id];
      if (wx < node.x - 6 || wx > node.x + node.w + 6 || wy < node.y - 5 || wy > node.y + node.h + 5) continue;
      if (node.depth === 0) {
        return {
          id,
          mode: "child",
          side: layoutMode === "both" && wx < node.x + node.w / 2 ? "l" : "r",
        };
      }
      const relativeY = (wy - node.y) / node.h;
      return { id, mode: relativeY < 0.3 ? "before" : relativeY > 0.7 ? "after" : "child" };
    }
    return null;
  };

  const toWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return screenToWorld({ x: clientX - rect.left, y: clientY - rect.top }, viewRef.current);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button === 2) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-action]") || target.closest("textarea")) return;
    const container = event.currentTarget;
    const nodeElement = target.closest("[data-node]") as HTMLElement | null;
    activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      container.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not supported in every embedded browser.
    }

    if (activePointers.current.size >= 2) {
      const points = Array.from(activePointers.current.entries()).slice(-2);
      const rect = container.getBoundingClientRect();
      const a = points[0][1];
      const b = points[1][1];
      const center = { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const startView = viewRef.current;
      gesture.current = {
        type: "pinch",
        ids: [points[0][0], points[1][0]],
        startView,
        anchor: screenToWorld(center, startView),
        distance,
      };
      onManualInteraction();
      setDrag(null);
      return;
    }

    if (nodeElement) {
      const id = nodeElement.dataset.node!;
      const node = layoutRef.current.nodes[id];
      if (!node) return;
      nodeElement.focus({ preventScroll: true });
      onSelect(id);
      const point = toWorld(event.clientX, event.clientY);
      gesture.current = {
        type: "node",
        id,
        sx: event.clientX,
        sy: event.clientY,
        moved: false,
        ox: point.x - node.x,
        oy: point.y - node.y,
      };
    } else {
      const view = viewRef.current;
      gesture.current = { type: "pan", sx: event.clientX, sy: event.clientY, vx: view.x, vy: view.y };
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const currentGesture = gesture.current;
    if (!currentGesture) return;
    if (event.pointerType === "mouse" && event.buttons === 0) {
      activePointers.current.delete(event.pointerId);
      gesture.current = null;
      setDrag(null);
      return;
    }
    if (currentGesture.type === "pinch") {
      const a = activePointers.current.get(currentGesture.ids[0]);
      const b = activePointers.current.get(currentGesture.ids[1]);
      if (!a || !b) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const center = { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      setView(pinchView(currentGesture.startView, currentGesture.anchor, center, distance / currentGesture.distance));
      return;
    }
    if (currentGesture.type === "pan") {
      onManualInteraction();
      setView({
        ...viewRef.current,
        x: currentGesture.vx + event.clientX - currentGesture.sx,
        y: currentGesture.vy + event.clientY - currentGesture.sy,
      });
      return;
    }
    if (!currentGesture.moved && Math.hypot(event.clientX - currentGesture.sx, event.clientY - currentGesture.sy) < 5) return;
    const node = layoutRef.current.nodes[currentGesture.id];
    if (!node || node.depth === 0) return;
    currentGesture.moved = true;
    const point = toWorld(event.clientX, event.clientY);
    setDrag({
      id: currentGesture.id,
      wx: point.x,
      wy: point.y,
      ox: currentGesture.ox,
      oy: currentGesture.oy,
      target: findTarget(point.x, point.y, currentGesture.id),
    });
  };

  const finishPointer = (event: ReactPointerEvent<HTMLDivElement>, canceled: boolean) => {
    const currentGesture = gesture.current;
    activePointers.current.delete(event.pointerId);
    const container = event.currentTarget;
    try {
      if (container.hasPointerCapture(event.pointerId)) container.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already have been released by the browser.
    }
    if (currentGesture?.type === "pinch") {
      const remaining = Array.from(activePointers.current.entries())[0];
      gesture.current = remaining
        ? { type: "pan", sx: remaining[1].x, sy: remaining[1].y, vx: viewRef.current.x, vy: viewRef.current.y }
        : null;
      setDrag(null);
      return;
    }
    gesture.current = null;
    const currentDrag = dragRef.current;
    if (!canceled && currentGesture?.type === "node" && currentGesture.moved && currentDrag?.target) {
      onMove(currentGesture.id, currentDrag.target);
    }
    setDrag(null);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => finishPointer(event, false);
  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => finishPointer(event, true);

  return { drag, isUnder, onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
