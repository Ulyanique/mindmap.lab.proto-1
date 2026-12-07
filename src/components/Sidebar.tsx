import { useState } from "react";
import { ChevronRight, Copy, FileUp, Plus, Trash2 } from "lucide-react";
import type { MapDoc } from "../types";
import { cn } from "../utils/cn";
import { countNodes } from "../lib/tree";
import { IconBtn, SectionTitle } from "./ui";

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

  const rows: { id: string; depth: number }[] = [];
  const walk = (id: string, depth: number) => {
    rows.push({ id, depth });
    p.doc.nodes[id].children.forEach((c) => walk(c, depth + 1));
  };
  walk(p.doc.root, 0);

  // скрываем потомков свёрнутых узлов
  const hidden = new Set<string>();
  const visible = rows.filter((r) => {
    const parent = p.doc.nodes[r.id].parent;
    if (parent && (hidden.has(parent) || p.doc.nodes[parent].collapsed)) {
      hidden.add(r.id);
      return false;
    }
    return true;
  });

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex h-9 shrink-0 border-b border-line font-mono text-[11px] uppercase tracking-wider">
        {(
          [
            ["outline", "Структура"],
            ["maps", `Карты ${p.docs.length}`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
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
        <div className="flex min-h-0 flex-1 flex-col">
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
                onClick={() => p.onOpen(d.id)}
                className={cn(
                  "group flex cursor-pointer items-center gap-2 border-l-2 border-transparent px-3 py-2 hover:bg-hover",
                  d.id === p.activeId && "border-fg bg-hover",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate">{d.name || "Без названия"}</div>
                  <div className="font-mono text-[10px] text-muted">
                    {countNodes(d)} узл. · {new Date(d.updated).toLocaleDateString("ru-RU")}
                  </div>
                </div>
                <div className="hidden group-hover:flex">
                  <IconBtn
                    title="Дублировать"
                    className="h-6 w-6"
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
        <div className="min-h-0 flex-1 overflow-y-auto py-1">
          {visible.map(({ id, depth }) => {
            const n = p.doc.nodes[id];
            const has = n.children.length > 0;
            return (
              <div
                key={id}
                onClick={() => p.onSelect(id)}
                className={cn(
                  "flex h-6 cursor-pointer items-center border-l-2 border-transparent pr-2 hover:bg-hover",
                  p.selected === id && "border-accent bg-hover",
                )}
                style={{ paddingLeft: 6 + depth * 12 }}
              >
                <button
                  className={cn(
                    "mr-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-muted hover:text-fg",
                    !has && "invisible",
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
      )}
    </aside>
  );
}
