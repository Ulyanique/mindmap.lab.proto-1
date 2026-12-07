import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  CircleHelp,
  Ellipsis,
  Maximize,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  Search,
  Sun,
  Undo2,
} from "lucide-react";
import type { LayoutMode } from "../types";
import { cn } from "../utils/cn";
import { IconBtn, VDivider } from "./ui";

export type ExportKind = "png" | "svg" | "md" | "json";

interface Props {
  name: string;
  onRename(n: string): void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  layout: LayoutMode;
  onLayout(m: LayoutMode): void;
  onSearch(): void;
  onFit(): void;
  theme: "light" | "dark";
  onTheme(): void;
  sidebar: boolean;
  onSidebar(): void;
  inspector: boolean;
  onInspector(): void;
  onExport(k: ExportKind): void;
  onImport(): void;
  onHelp(): void;
  onContextActions(x: number, y: number, trigger: HTMLElement): void;
}

export default function TopBar(p: Props) {
  const [menu, setMenu] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ left: 8, top: 48 });
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setMenu(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menu]);

  const toggleFileMenu = () => {
    if (menu) {
      setMenu(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuPosition({
        left: Math.max(8, Math.min(rect.right - 208, window.innerWidth - 216)),
        top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 240)),
      });
    }
    setMenu(true);
  };

  const items: { label: string; ext: string; kind: ExportKind }[] = [
    { label: "Изображение", ext: "PNG", kind: "png" },
    { label: "Вектор", ext: "SVG", kind: "svg" },
    { label: "Структура", ext: "MD", kind: "md" },
    { label: "Карта", ext: "JSON", kind: "json" },
  ];

  return (
    <header className="flex h-11 shrink-0 touch-pan-x items-center gap-0.5 overflow-x-auto border-b border-line bg-bg px-2 sm:h-10">
      <IconBtn title="Панель карт (Ctrl+B)" active={p.sidebar} onClick={p.onSidebar}>
        <PanelLeft size={15} />
      </IconBtn>
      <VDivider />
      <div className="mr-2 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em]">
        <span className="inline-block h-2.5 w-2.5 bg-fg" />
        <span className="hidden sm:inline">MIND</span>
      </div>
      <input
        value={p.name}
        onChange={(e) => p.onRename(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        spellCheck={false}
        className="h-10 w-24 min-w-0 shrink-0 border border-transparent bg-transparent px-2 text-[13px] outline-none hover:border-line focus:border-fg sm:h-7 sm:w-56"
        aria-label="Название карты"
      />

      <div className="flex-1" />

      <IconBtn title="Отменить (Ctrl+Z)" disabled={!p.canUndo} onClick={p.onUndo}>
        <Undo2 size={15} />
      </IconBtn>
      <IconBtn title="Повторить (Ctrl+Shift+Z)" disabled={!p.canRedo} onClick={p.onRedo}>
        <Redo2 size={15} />
      </IconBtn>
      <button
        ref={actionsRef}
        type="button"
        aria-label="Контекстные действия (Shift+F10)"
        title="Контекстные действия (Shift+F10)"
        onClick={() => {
          const rect = actionsRef.current?.getBoundingClientRect();
          if (rect && actionsRef.current) p.onContextActions(rect.left, rect.bottom, actionsRef.current);
        }}
        className="hidden h-11 w-11 shrink-0 items-center justify-center text-muted hover:bg-hover hover:text-fg md:inline-flex md:h-7 md:w-7"
      >
        <Ellipsis size={16} />
      </button>
      <VDivider />

      <div className="flex border border-line">
        <button
          title="Две стороны"
          onClick={() => p.onLayout("both")}
          className={cn(
            "inline-flex h-10 w-10 items-center justify-center text-muted hover:text-fg sm:h-6 sm:w-7",
            p.layout === "both" && "bg-fg text-bg hover:text-bg",
          )}
        >
          <ArrowLeftRight size={13} />
        </button>
        <button
          title="Только вправо"
          onClick={() => p.onLayout("right")}
          className={cn(
            "inline-flex h-10 w-10 items-center justify-center border-l border-line text-muted hover:text-fg sm:h-6 sm:w-7",
            p.layout === "right" && "bg-fg text-bg hover:text-bg",
          )}
        >
          <ArrowRight size={13} />
        </button>
      </div>
      <VDivider />

      <IconBtn title="Поиск (Ctrl+F)" onClick={p.onSearch}>
        <Search size={15} />
      </IconBtn>
      <IconBtn title="Вписать в экран (Ctrl+0)" onClick={p.onFit}>
        <Maximize size={15} />
      </IconBtn>
      <VDivider />

      <div ref={ref} className="relative">
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={menu}
          aria-controls={menu ? "file-actions-panel" : undefined}
          onClick={toggleFileMenu}
          className={cn(
            "inline-flex h-11 items-center gap-1 px-2 font-mono text-[11px] uppercase tracking-wider text-muted hover:bg-hover hover:text-fg sm:h-7",
            menu && "bg-hover text-fg",
          )}
        >
          Файл <ChevronDown size={12} />
        </button>
        {menu && createPortal(
          <div
            ref={menuRef}
            id="file-actions-panel"
            role="region"
            aria-label="Импорт и экспорт"
            className="fixed z-[100] max-h-[calc(100vh-16px)] w-52 overflow-y-auto border border-fg bg-bg py-1 shadow-xl"
            style={menuPosition}
          >
            <div className="px-3 pb-1 pt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              Экспорт
            </div>
            {items.map((i) => (
              <button
                key={i.kind}
                onClick={() => {
                  setMenu(false);
                  p.onExport(i.kind);
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-hover"
              >
                <span>{i.label}</span>
                <span className="font-mono text-[10px] text-muted">.{i.ext.toLowerCase()}</span>
              </button>
            ))}
            <div className="my-1 border-t border-line" />
            <button
              onClick={() => {
                setMenu(false);
                p.onImport();
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-hover"
            >
              <span>Импорт файла…</span>
              <span className="font-mono text-[10px] text-muted">json md txt</span>
            </button>
          </div>,
          document.body,
        )}
      </div>

      <IconBtn title={p.theme === "dark" ? "Светлая тема" : "Тёмная тема"} onClick={p.onTheme}>
        {p.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
      </IconBtn>
      <IconBtn title="Справка (?)" onClick={p.onHelp}>
        <CircleHelp size={15} />
      </IconBtn>
      <VDivider />
      <IconBtn title="Свойства узла (Ctrl+I)" active={p.inspector} onClick={p.onInspector}>
        <PanelRight size={15} />
      </IconBtn>
    </header>
  );
}
