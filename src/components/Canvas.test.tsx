// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { createRef } from "react";
import Canvas, { type CanvasApi } from "./Canvas";
import { addChild, createDoc } from "../lib/tree";
import { computeLayout } from "../lib/layout";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("canvas accessibility", () => {
  it("exposes map nodes as labeled tree items with selection and depth", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => ({ measureText: (text: string) => ({ width: text.length * 7 }) }) as never,
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const initial = createDoc("Map", "Canvas root");
    const [doc, child] = addChild(initial, initial.root, { text: "Child node" });
    const apiRef = createRef<CanvasApi>();
    const { container } = render(
      <Canvas
        layout={computeLayout(doc)}
        docId={doc.id}
        layoutMode={doc.layout}
        selected={child}
        editing={null}
        draft=""
        matches={null}
        currentMatch={null}
        apiRef={apiRef}
        onSelect={vi.fn()}
        onEdit={vi.fn()}
        onDraft={vi.fn()}
        onCommit={vi.fn()}
        onCancel={vi.fn()}
        onToggle={vi.fn()}
        onAddChild={vi.fn()}
        onMove={vi.fn()}
      />,
    );

    expect(screen.getByRole("tree", { name: "Интеллект-карта" })).toBeTruthy();
    const selected = screen.getByRole("treeitem", { name: "Child node" });
    expect(selected.getAttribute("aria-level")).toBe("2");
    expect(selected.getAttribute("aria-selected")).toBe("true");
    const audit = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(audit.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("refits after a panel-driven resize only while the user is in fit mode", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => ({ measureText: (text: string) => ({ width: text.length * 7 }) }) as never,
    );
    let resize: ResizeObserverCallback | undefined;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const viewport = { width: 700, height: 450 };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () =>
        ({
          x: 0,
          y: 0,
          left: 0,
          top: 0,
          right: viewport.width,
          bottom: viewport.height,
          width: viewport.width,
          height: viewport.height,
          toJSON: () => ({}),
        }) as DOMRect,
    );
    const initial = createDoc("Map", "Canvas root");
    const [doc, child] = addChild(initial, initial.root, { text: "A wide branch" });
    const apiRef = createRef<CanvasApi>();
    const { container } = render(
      <Canvas
        layout={computeLayout(doc)}
        docId={doc.id}
        layoutMode={doc.layout}
        selected={child}
        editing={null}
        draft=""
        matches={null}
        currentMatch={null}
        apiRef={apiRef}
        onSelect={vi.fn()}
        onEdit={vi.fn()}
        onDraft={vi.fn()}
        onCommit={vi.fn()}
        onCancel={vi.fn()}
        onToggle={vi.fn()}
        onAddChild={vi.fn()}
        onMove={vi.fn()}
      />,
    );
    const tree = container.querySelector<HTMLElement>('[role="tree"]')!;
    const scale = () => Number(/scale\(([^)]+)\)/.exec(tree.style.transform)?.[1]);
    const initialScale = scale();

    viewport.width = 360;
    act(() => resize?.([{ contentRect: { width: 360, height: 450 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(scale()).toBeLessThan(initialScale);

    act(() => apiRef.current?.zoomBy(1.5));
    const manualScale = scale();
    viewport.width = 320;
    act(() => resize?.([{ contentRect: { width: 320, height: 450 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(scale()).toBeCloseTo(manualScale);
  });
});
