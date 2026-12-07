// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function mockAppBrowser(viewportWidth = 1024) {
  vi.stubGlobal("innerWidth", viewportWidth);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => ({ measureText: (text: string) => ({ width: text.length * 7 }) }) as never,
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(_callback: ResizeObserverCallback) {}
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
}

describe("context-sensitive app actions", () => {
  it("opens node-specific actions from the canvas and omits root-only-inapplicable commands", () => {
    mockAppBrowser();
    const { container } = render(<App />);
    expect(screen.getByRole("navigation", { name: "Быстрые действия с узлом" })).toBeTruthy();
    const canvasSurface = container.querySelector<HTMLElement>("[data-canvas-surface]")!;
    fireEvent.contextMenu(canvasSurface, { clientX: 20, clientY: 25, button: 2 });
    expect(screen.getByRole("menuitem", { name: "Вставить как главные ветви" })).toBeTruthy();

    const canvasNode = container.querySelector<HTMLElement>('[data-node][aria-label="Структура"]')!;
    fireEvent.contextMenu(canvasNode, {
      clientX: 120,
      clientY: 90,
      button: 2,
    });
    expect(screen.getByRole("menu", { name: "Структура" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Добавить соседний узел" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Действия с узлом" })).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: "Действия с узлом" }));
    expect(screen.getByRole("menuitem", { name: "Удалить ветку" }).hasAttribute("disabled")).toBe(false);

    const rootNode = container.querySelector<HTMLElement>('[data-node][aria-level="1"]')!;
    fireEvent.contextMenu(rootNode, { clientX: 80, clientY: 60, button: 2 });
    expect(screen.getByRole("menu", { name: "Mind Map" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Добавить соседний узел" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Действия с узлом" }));
    expect(screen.getByRole("menuitem", { name: "Удалить ветку" }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(screen.getByRole("tab", { name: /Карты/ }));
    const mapRow = container.querySelector<HTMLElement>("[data-map-id]")!;
    fireEvent.contextMenu(mapRow, { clientX: 140, clientY: 100, button: 2 });
    expect(screen.getByRole("menu", { name: "Быстрый старт" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Открыть эту карту" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Действия с узлом" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Контекстные действия (Shift+F10)" }));
    expect(screen.getByRole("menu", { name: "Mind Map" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Импорт и экспорт" }));
    expect(screen.getByRole("menuitem", { name: "Экспорт JSON" })).toBeTruthy();
  });

  it("keeps mobile drawers exclusive but allows side-by-side panels on desktop", () => {
    mockAppBrowser(390);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Свойства узла (Ctrl+I)" }));
    expect(screen.getByText("Цвет ветки")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Панель карт (Ctrl+B)" }));
    expect(screen.queryByText("Цвет ветки")).toBeNull();
    expect(screen.getByRole("tablist", { name: "Панели боковой панели" })).toBeTruthy();

    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    mockAppBrowser(1280);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Свойства узла (Ctrl+I)" }));
    expect(screen.getByText("Цвет ветки")).toBeTruthy();
    expect(screen.getByRole("tablist", { name: "Панели боковой панели" })).toBeTruthy();
  });
});
