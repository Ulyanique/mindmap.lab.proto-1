// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ContextMenu from "./ContextMenu";

afterEach(cleanup);

describe("context menu", () => {
  it("reveals nested actions on demand and supports keyboard navigation back", () => {
    const onClose = vi.fn();
    const onAction = vi.fn();
    render(
      <ContextMenu
        x={20}
        y={20}
        label="Узел"
        onClose={onClose}
        items={[
          { label: "Редактировать", action: onAction },
          { label: "Действия с узлом", children: [{ label: "Удалить ветку", action: onAction }] },
        ]}
      />,
    );

    expect(screen.getByRole("menu", { name: "Узел" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Действия с узлом" }));
    expect(screen.getByRole("menu", { name: "Действия с узлом" })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("menu", { name: "Действия с узлом" }), { key: "ArrowLeft" });
    expect(screen.getByRole("menu", { name: "Узел" })).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: "Редактировать" }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
