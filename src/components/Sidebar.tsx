import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Copy, FileUp, Plus, Trash2 } from "lucide-react";
import type { MapDoc } from "../types";
import { cn } from "../utils/cn";
import { countNodes } from "../lib/tree";
import { IconBtn, SectionTitle } from "./ui";

const DESKTOP_OUTLINE_ROW_HEIGHT = 24;
const MOBILE_OUTLINE_ROW_HEIGHT = 44;
const OUTLINE_OVERSCAN = 8;

interface Props {
  docs: MapDoc[];
  activeId: string;
  doc: MapDoc;
  selected: string;
  onOpen(id: string): void;
  onNew(): void;
  onDuplicate(id: string): void;
  onDelete(id: string): void;
  onImport(): void;
  onSelect(id: string): void;
  onToggle(id: string): void;
}

export default function Sidebar(p: Props) {
  const [tab, setTab] = useState<"maps" | "outline">("outline");
  const [rowHeight, setRowHeight] = useState(() =>
    window.matchMedia?.("(max-width: 767px)").matches ? MOBILE_OUTLINE_ROW_HEIGHT : DESKTOP_OUTLINE_ROW_HEIGHT,
  );
  const [outlineScroll, setOutlineScroll] = useState({ top: 0, height: 480 });
  const outlineRef = useRef<HTMLDivElement>(null);
  const outlineViewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 767px)");
    if (!media) return;
    const updateRowHeight = () =>
      setRowHeight(media.matches ? MOBILE_OUTLINE_ROW_HEIGHT : DESKTOP_OUTLINE_ROW_HEIGHT);
    updateRowHeight();
    media.addEventListener("change", updateRowHeight);
    return () => media.removeEventListener("change", updateRowHeight);
  }, []);

  useEffect(() => {
    const viewport = outlineViewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      setOutlineScroll((current) => ({ ...current, height: entry.contentRect.height }));
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const rows = useMemo(() => {
    const result: { id: string; depth: number }[] = [];
    const walk = (id: string, depth: number) => {
      result.push({ id, depth });
      p.doc.nodes[id].children.forEach((child) => walk(child, depth + 1));
    };
    walk(p.doc.root, 0);
    return result;
  }, [p.doc]);

  // Скрываем потомков свёрнутых узлов, не пересчитывая список при простом выборе.
  const visible = useMemo(() => {
    const hidden = new Set<string>();
    return rows.filter((row) => {
      const parent = p.doc.nodes[row.id].parent;
      if (parent && (hidden.has(parent) || p.doc.nodes[parent].collapsed)) {
        hidden.add(row.id);
        return false;
      }
      return true;
    });
  }, [rows, p.doc]);
  const firstRow = Math.max(0, Math.floor(outlineScroll.top / rowHeight) - OUTLINE_OVERSCAN);
  const lastRow = Math.min(
    visible.length,
    Math.ceil((outlineScroll.top + outlineScroll.height) / rowHeight) + OUTLINE_OVERSCAN,
  );
  const windowRows = visible.slice(firstRow, lastRow);

  useEffect(() => {
    const tree = outlineRef.current;
    const viewport = outlineViewportRef.current;
    if (!tree?.contains(document.activeElement) || !viewport) return;
    const selectedIndex = visible.findIndex((row) => row.id === p.selected);
    if (selectedIndex < 0) return;
    const rowTop = 4 + selectedIndex * rowHeight;
    const outsideViewport =
      rowTop < viewport.scrollTop ||
      rowTop + rowHeight > viewport.scrollTop + viewport.clientHeight;
    if (outsideViewport) {
      const top = Math.max(0, rowTop - rowHeight);
      viewport.scrollTop = top;
      setOutlineScroll({ top, height: viewport.clientHeight });
      return;
    }
    Array.from(tree.querySelectorAll<HTMLElement>("[data-outline-node]")).find(
      (row) => row.dataset.outlineNode === p.selected,
    )?.focus({ preventScroll: true });
  }, [p.selected, p.doc, firstRow, rowHeight]);

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-panel max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-20 max-md:w-[min(18rem,88vw)] max-md:shadow-xl">
      <div
        role="tablist"
        aria-label="Панели боковой панели"
        className="flex h-9 shrink-0 border-b border-line font-mono text-[11px] uppercase tracking-wider"
      >
        {(
          [
            ["outline", "Структура"],
            ["maps", `Карты ${p.docs.length}`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            id={`sidebar-tab-${k}`}
            type="button"
            role="tab"
            aria-selected={tab === k}
            tabIndex={tab === k ? 0 : -1}
            onClick={() => setTab(k)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const next = k === "outline" ? "maps" : "outline";
              setTab(next);
              document.getElementById(`sidebar-tab-${next}`)?.focus();
            }}
            className={cn(
              "flex-1 border-b-2 border-transparent text-muted hover:text-fg",
              tab === k && "border-fg text-fg",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "maps" ? (
        <div
          role="tabpanel"
          aria-labelledby="sidebar-tab-maps"
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex items-center justify-between pr-2">
            <SectionTitle>Все карты</SectionTitle>
            <div className="flex">
              <IconBtn title="Импорт файла" onClick={p.onImport}>
                <FileUp size={14} />
              </IconBtn>
              <IconBtn title="Новая карта" onClick={p.onNew}>
                <Plus size={15} />
              </IconBtn>
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {p.docs.map((d) => (
              <li
                key={d.id}
                data-map-id={d.id}
                className="group flex items-center gap-2 border-l-2 border-transparent px-1 hover:bg-hover"
              >
                <button
                  type="button"
                  aria-current={d.id === p.activeId ? "page" : undefined}
                  onClick={() => p.onOpen(d.id)}
                  className="min-w-0 flex-1 px-2 py-2 text-left"
                >
                  <span className="block truncate">{d.name || "Без названия"}</span>
                  <span className="block font-mono text-[10px] text-muted">
                    {countNodes(d)} узл. · {new Date(d.updated).toLocaleDateString("ru-RU")}
                  </span>
                </button>
                <div className="hidden group-hover:flex group-focus-within:flex">
                  <IconBtn
                    title="Дублировать"
                    className="h-10 w-10 sm:h-6 sm:w-6"
                    onClick={() => p.onDuplicate(d.id)}
                  >
                    <Copy size={13} />
                  </IconBtn>
                  <IconBtn title="Удалить" className="h-6 w-6" onClick={() => p.onDelete(d.id)}>
                    <Trash2 size={13} />
                  </IconBtn>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div
          ref={outlineViewportRef}
          role="tabpanel"
          aria-labelledby="sidebar-tab-outline"
          className="min-h-0 flex-1 overflow-y-auto"
          onScroll={(e) =>
            setOutlineScroll({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })
          }
        >
          <div
            ref={outlineRef}
            role="tree"
            aria-label="Структура карты"
            className="relative py-1"
            style={{ height: Math.max(rowHeight, visible.length * rowHeight) + 8 }}
          >
          {windowRows.map(({ id, depth }, windowIndex) => {
            const index = firstRow + windowIndex;
            const n = p.doc.nodes[id];
            const has = n.children.length > 0;
            return (
              <div
                key={id}
                data-outline-node={id}
                role="treeitem"
                aria-label={n.text || "Пустой узел"}
                aria-level={depth + 1}
                aria-selected={p.selected === id}
                aria-expanded={has ? !n.collapsed : undefined}
                tabIndex={p.selected === id ? 0 : -1}
                onClick={(e) => {
                  e.currentTarget.focus();
                  p.onSelect(id);
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  let next: string | undefined;
                  if (e.key === "ArrowDown") next = visible[index + 1]?.id;
                  else if (e.key === "ArrowUp") next = visible[index - 1]?.id;
                  else if (e.key === "Home") next = visible[0]?.id;
                  else if (e.key === "End") next = visible[visible.length - 1]?.id;
                  else if (e.key === "ArrowLeft") {
                    if (has && !n.collapsed) p.onToggle(id);
                    else if (n.parent) next = n.parent;
                  } else if (e.key === "ArrowRight" && has) {
                    if (n.collapsed) p.onToggle(id);
                    else next = n.children[0];
                  } else if (e.key === "Enter" || e.key === " ") {
                    p.onSelect(id);
                  } else return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (next) p.onSelect(next);
                }}
                className={cn(
                  "flex cursor-pointer items-center border-l-2 border-transparent pr-2 hover:bg-hover focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent",
                  p.selected === id && "border-accent bg-hover",
                )}
                style={{
                  position: "absolute",
                  top: 4 + index * rowHeight,
                  left: 0,
                  right: 0,
                  height: rowHeight,
                  paddingLeft: 6 + depth * 12,
                }}
              >
                <button
                  type="button"
                  aria-label={`${n.collapsed ? "Развернуть" : "Свернуть"} ${n.text || "узел"}`}
                  aria-expanded={has ? !n.collapsed : undefined}
                  disabled={!has}
                  className={cn(
                    "mr-0.5 flex h-11 w-11 shrink-0 items-center justify-center text-muted hover:text-fg disabled:invisible md:h-4 md:w-4",
                  )}
                  onClick={(e) => {
                    e.stopPropagation();
                    p.onToggle(id);
                  }}
                >
                  <ChevronRight
                    size={12}
                    className={cn("transition-transform", !n.collapsed && "rotate-90")}
                  />
                </button>
                <span
                  className="mr-1.5 inline-block h-1.5 w-1.5 shrink-0"
                  style={{ background: n.color ?? "var(--strong)" }}
                />
                <span
                  className={cn(
                    "truncate",
                    depth === 0 && "font-semibold",
                    !n.text && "italic text-muted",
                  )}
                >
                  {n.text.split("\n")[0] || "пусто"}
                </span>
              </div>
            );
          })}
          </div>
        </div>
      )}
    </aside>
  );
}
