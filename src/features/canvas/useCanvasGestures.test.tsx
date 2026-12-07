// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { computeLayout } from "../../lib/layout";
import { addChild, createDoc } from "../../lib/tree";
import { useCanvasGestures } from "./useCanvasGestures";
import type { View } from "./viewport";

const initialDoc = createDoc("Map", "Root");
const [gestureDoc] = addChild(initialDoc, initialDoc.root, { text: "Child" });

function GestureHarness({ layout }: { layout: ReturnType<typeof computeLayout> }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [view, setViewState] = useState<View>({ x: 20, y: 30, k: 1 });
  const viewRef = useRef(view);
  const setView = (next: View) => {
    viewRef.current = next;
    setViewState(next);
  };
  const gestures = useCanvasGestures({
    containerRef,
    layout,
    layoutMode: gestureDoc.layout,
    viewRef,
    setView,
    onManualInteraction: vi.fn(),
    onSelect: vi.fn(),
    onMove: vi.fn(),
  });
  return (
    <div
      ref={containerRef}
      data-testid="canvas"
      onPointerDown={gestures.onPointerDown}
      onPointerMove={gestures.onPointerMove}
      onPointerUp={gestures.onPointerUp}
      onPointerCancel={gestures.onPointerCancel}
    >
      <output data-testid="view">{JSON.stringify(view)}</output>
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("canvas pointer gestures", () => {
  it("pans with one pointer and zooms around a two-pointer pinch center", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => ({ measureText: (text: string) => ({ width: text.length * 7 }) }) as never,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 600,
      bottom: 400,
      width: 600,
      height: 400,
      toJSON: () => ({}),
    } as DOMRect);
    const layout = computeLayout(gestureDoc);
    const { getByTestId } = render(<GestureHarness layout={layout} />);
    const canvas = getByTestId("canvas");
    const readView = () => JSON.parse(screen.getByTestId("view").textContent!) as View;

    fireEvent.pointerDown(canvas, { pointerId: 1, pointerType: "touch", button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, pointerType: "touch", buttons: 1, clientX: 140, clientY: 125 });
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: "touch", clientX: 140, clientY: 125 });
    expect(readView()).toMatchObject({ x: 60, y: 55, k: 1 });

    fireEvent.pointerDown(canvas, { pointerId: 2, pointerType: "touch", button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(canvas, { pointerId: 3, pointerType: "touch", button: 0, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 3, pointerType: "touch", buttons: 1, clientX: 260, clientY: 100 });
    expect(readView().k).toBeCloseTo(1.6);
    fireEvent.pointerUp(canvas, { pointerId: 3, pointerType: "touch", clientX: 260, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 2, pointerType: "touch", clientX: 100, clientY: 100 });
  });
});
