// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import MobileActionBar from "./MobileActionBar";

afterEach(cleanup);

const baseProps = {
  isRoot: true,
  hasChildren: true,
  collapsed: false,
  isEditing: false,
  inspectorOpen: false,
  onAddChild: vi.fn(),
  onAddSibling: vi.fn(),
  onEdit: vi.fn(),
  onToggle: vi.fn(),
  onInspector: vi.fn(),
  onMore: vi.fn(),
};

describe("mobile action bar", () => {
  it("shows only actions valid for the root and runs branch toggle", () => {
    render(<MobileActionBar {...baseProps} />);

    expect(screen.getByRole("navigation", { name: "Быстрые действия с узлом" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Добавить дочерний узел" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Добавить соседний узел" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Свернуть ветку" }));
    expect(baseProps.onToggle).toHaveBeenCalledOnce();
  });

  it("offers an explicit finish-editing action instead of disabling the control", () => {
    const onEdit = vi.fn();
    render(<MobileActionBar {...baseProps} isEditing onEdit={onEdit} />);
    const done = screen.getByRole("button", { name: "Завершить редактирование" });
    expect((done as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(done);
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it("adds sibling and omits collapse for a leaf branch", () => {
    const onAddSibling = vi.fn();
    render(
      <MobileActionBar
        {...baseProps}
        isRoot={false}
        hasChildren={false}
        onAddSibling={onAddSibling}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Добавить соседний узел" }));
    expect(onAddSibling).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Свернуть ветку" })).toBeNull();
  });
});
