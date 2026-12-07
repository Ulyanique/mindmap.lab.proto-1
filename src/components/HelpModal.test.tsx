// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import HelpModal from "./HelpModal";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("help dialog accessibility", () => {
  it("has a labeled modal dialog, traps tab focus, and restores focus on close", async () => {
    const opener = document.createElement("button");
    opener.textContent = "Open help";
    document.body.append(opener);
    opener.focus();
    const onClose = vi.fn();
    const updatedOnClose = vi.fn();
    const view = render(<HelpModal onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Горячие клавиши" });
    const close = screen.getByRole("button", { name: "Закрыть справку" });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(close, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    const result = await axe.run(dialog, { rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);

    view.rerender(<HelpModal onClose={updatedOnClose} />);
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    expect(updatedOnClose).toHaveBeenCalledOnce();
    view.unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
