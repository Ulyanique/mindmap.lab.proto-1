import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type ContextMenuEntry =
  | { label: string; action: () => void; shortcut?: string; disabled?: boolean }
  | { label: string; children: ContextMenuEntry[] }
  | { separator: true };

interface Props {
  x: number;
  y: number;
  label: string;
  items: ContextMenuEntry[];
  onClose(restoreFocus?: boolean): void;
}

function isSeparator(entry: ContextMenuEntry): entry is { separator: true } {
  return "separator" in entry;
}

function isSubmenu(entry: ContextMenuEntry): entry is { label: string; children: ContextMenuEntry[] } {
  return "children" in entry;
}

/** Compact, keyboard-operable menu with one-level-at-a-time progressive disclosure. */
export default function ContextMenu({ x, y, label, items, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [stack, setStack] = useState<{ title: string; items: ContextMenuEntry[] }[]>([
    { title: label, items },
  ]);
  const current = stack[stack.length - 1];
  const position = useMemo(
    () => ({
      left: Math.max(8, Math.min(x, window.innerWidth - 272)),
      top: Math.max(8, Math.min(y, window.innerHeight - Math.min(window.innerHeight - 16, 480) - 8)),
    }),
    [x, y],
  );

  useEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']:not(:disabled)")?.focus();
  }, [stack]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onCloseRef.current(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const activate = (entry: ContextMenuEntry) => {
    if (isSeparator(entry)) return;
    if (isSubmenu(entry)) {
      setStack((currentStack) => [...currentStack, { title: entry.label, items: entry.children }]);
      return;
    }
    onClose(false);
    entry.action();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (stack.length > 1) setStack((currentStack) => currentStack.slice(0, -1));
      else onClose(true);
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      onClose(true);
      return;
    }
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>("[data-current-menu-item]:not(:disabled)") ?? [],
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      buttons[(index + direction + buttons.length) % buttons.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      (event.key === "Home" ? buttons[0] : buttons[buttons.length - 1])?.focus();
    } else if (event.key === "ArrowLeft" && stack.length > 1) {
      event.preventDefault();
      setStack((currentStack) => currentStack.slice(0, -1));
    } else if (event.key === "ArrowRight") {
      const focused = buttons[index];
      const entry = current.items.find((item) => !isSeparator(item) && item.label === focused?.dataset.label);
      if (entry && isSubmenu(entry)) {
        event.preventDefault();
        activate(entry);
      }
    }
  };

  return (
    <div
      ref={menuRef}
      data-context-menu
      role="presentation"
      className="fixed z-50 w-[min(264px,calc(100vw-16px))] border border-fg bg-bg text-fg shadow-xl"
      style={position}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <div className="flex h-9 items-center border-b border-line px-1">
        {stack.length > 1 && (
          <button
            type="button"
            aria-label="Назад в меню"
            onClick={() => setStack((currentStack) => currentStack.slice(0, -1))}
            className="flex h-8 w-8 shrink-0 items-center justify-center text-muted hover:bg-hover hover:text-fg"
          >
            <ChevronLeft size={15} />
          </button>
        )}
        <div className="min-w-0 flex-1 truncate px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          {current.title}
        </div>
      </div>
      <div
        role="menu"
        aria-label={current.title}
        className="max-h-[min(70vh,480px)] overflow-y-auto p-1"
        onKeyDown={onMenuKeyDown}
      >
        {current.items.map((entry, index) => {
          if (isSeparator(entry)) return <div key={`separator-${index}`} role="separator" className="my-1 border-t border-line" />;
          const submenu = isSubmenu(entry);
          const disabled = !submenu && entry.disabled;
          return (
            <button
              key={`${entry.label}-${index}`}
              type="button"
              role="menuitem"
              aria-haspopup={submenu ? "menu" : undefined}
              aria-label={entry.label}
              disabled={disabled}
              data-current-menu-item
              data-label={entry.label}
              onClick={() => activate(entry)}
              className="flex min-h-10 w-full items-center gap-3 px-3 text-left text-[13px] hover:bg-hover focus-visible:bg-hover focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              {!submenu && !disabled && "shortcut" in entry && entry.shortcut && (
                <span className="shrink-0 font-mono text-[10px] text-muted">{entry.shortcut}</span>
              )}
              {submenu && <ChevronRight size={14} className="shrink-0 text-muted" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
