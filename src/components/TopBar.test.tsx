// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import TopBar from "./TopBar";

afterEach(cleanup);

describe("TopBar file actions", () => {
  it("renders the file menu in a viewport-level portal above the scrolling toolbar", () => {
    const onExport = vi.fn();
    render(
      <TopBar
        name="Map"
        onRename={vi.fn()}
        canUndo={false}
        canRedo={false}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        layout="both"
        onLayout={vi.fn()}
        onSearch={vi.fn()}
        onFit={vi.fn()}
        theme="light"
        onTheme={vi.fn()}
        sidebar={false}
        onSidebar={vi.fn()}
        inspector={false}
        onInspector={vi.fn()}
        onExport={onExport}
        onImport={vi.fn()}
        onHelp={vi.fn()}
        onContextActions={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Файл" }));
    const panel = screen.getByRole("region", { name: "Импорт и экспорт" });
    expect(panel.parentElement).toBe(document.body);
    expect((panel as HTMLElement).className).toContain("fixed");
    expect((panel as HTMLElement).className).toContain("z-[100]");

    fireEvent.click(screen.getByRole("button", { name: /Изображение/ }));
    expect(onExport).toHaveBeenCalledWith("png");
    expect(screen.queryByRole("region", { name: "Импорт и экспорт" })).toBeNull();
  });
});
