import { ArrowLeft, ArrowRight, ChevronsDownUp, ChevronsUpDown, Plus, Trash2, X } from "lucide-react";
import type { MapDoc, Side } from "../types";
import { COLORS } from "../types";
import { cn } from "../utils/cn";
import { depthOf, subtreeIds } from "../lib/tree";
import { SectionTitle } from "./ui";

interface Props {
  doc: MapDoc;
  id: string;
  onColor(c: string | undefined): void;
  onNote(t: string): void;
  onToggle(): void;
  onAddChild(): void;
  onDelete(): void;
  onSide(s: Side): void;
  onClose(): void;
}

export default function Inspector({
  doc,
  id,
  onColor,
  onNote,
  onToggle,
  onAddChild,
  onDelete,
  onSide,
  onClose,
}: Props) {
  const n = doc.nodes[id];
  if (!n) return null;
  const isRoot = !n.parent;
  const own = subtreeIds(doc, id).length - 1;
  const level = depthOf(doc, id);
  const topLevel = n.parent === doc.root;

  return (
    <aside className="flex w-64 shrink-0 flex-col overflow-y-auto border-l border-line bg-panel max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-20 max-md:w-[min(20rem,90vw)] max-md:shadow-xl">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-line pl-3 pr-1 font-mono text-[11px] uppercase tracking-wider">
        <span>Узел</span>
        <button
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center text-muted hover:bg-hover hover:text-fg sm:h-7 sm:w-7"
          title="Закрыть"
        >
          <X size={14} />
        </button>
      </div>

      <div className="border-b border-line px-3 py-3">
        <div className="line-clamp-3 whitespace-pre-wrap break-words text-[13px] font-medium">
          {n.text || <span className="italic text-muted">без текста</span>}
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-px border border-line bg-line font-mono text-[10px] text-muted">
          {[
            ["Уровень", level],
            ["Потомки", own],
            ["Дети", n.children.length],
          ].map(([k, v]) => (
            <div key={k} className="bg-panel px-2 py-1.5">
              <dt className="uppercase tracking-wider">{k}</dt>
              <dd className="mt-0.5 text-sm text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <SectionTitle>Цвет ветки</SectionTitle>
      <div className="flex flex-wrap gap-1.5 px-3 pb-3">
        <button
          title="Без цвета (0)"
          onClick={() => onColor(undefined)}
          className={cn(
            "flex h-10 w-10 items-center justify-center border border-strong sm:h-6 sm:w-6",
            !n.color && "outline outline-2 outline-offset-2 outline-accent",
          )}
        >
          <span className="block h-px w-4 rotate-45 bg-strong" />
        </button>
        {COLORS.map((c) => (
          <button
            key={c.value}
            title={`${c.name} (${c.key})`}
            onClick={() => onColor(c.value)}
            className={cn(
              "h-10 w-10 sm:h-6 sm:w-6",
              n.color === c.value && "outline outline-2 outline-offset-2 outline-accent",
            )}
            style={{ background: c.value }}
          />
        ))}
      </div>

      {topLevel && doc.layout === "both" && (
        <>
          <SectionTitle>Сторона</SectionTitle>
          <div className="mx-3 mb-3 flex border border-line">
            {(
              [
                ["l", "Слева", ArrowLeft],
                ["r", "Справа", ArrowRight],
              ] as const
            ).map(([s, label, Icon]) => (
              <button
                key={s}
                onClick={() => onSide(s)}
                className={cn(
                  "flex h-11 flex-1 items-center justify-center gap-1.5 text-muted hover:text-fg sm:h-7",
                  (n.side ?? "r") === s && "bg-fg text-bg hover:text-bg",
                  s === "r" && "border-l border-line",
                )}
              >
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>
        </>
      )}

      <SectionTitle>Заметка</SectionTitle>
      <div className="px-3 pb-3">
        <textarea
          aria-label="Заметка к узлу"
          value={n.note ?? ""}
          onChange={(e) => onNote(e.target.value)}
          placeholder="Текст заметки…"
          rows={6}
          className="w-full resize-y border border-line bg-bg p-2 text-[12px] leading-5 outline-none focus:border-fg"
        />
      </div>

      <SectionTitle>Действия</SectionTitle>
      <div className="flex flex-col border-y border-line">
        <button
          onClick={onAddChild}
          className="flex h-11 items-center gap-2 px-3 text-left hover:bg-hover sm:h-8"
        >
          <Plus size={13} className="text-muted" /> Добавить дочерний
          <span className="ml-auto font-mono text-[10px] text-muted">Tab</span>
        </button>
        {n.children.length > 0 && (
          <button
            onClick={onToggle}
            className="flex h-11 items-center gap-2 border-t border-line px-3 text-left hover:bg-hover sm:h-8"
          >
            {n.collapsed ? (
              <ChevronsUpDown size={13} className="text-muted" />
            ) : (
              <ChevronsDownUp size={13} className="text-muted" />
            )}
            {n.collapsed ? "Развернуть" : "Свернуть"}
            <span className="ml-auto font-mono text-[10px] text-muted">Space</span>
          </button>
        )}
        {!isRoot && (
          <button
            onClick={onDelete}
            className="flex h-11 items-center gap-2 border-t border-line px-3 text-left hover:bg-hover sm:h-8"
          >
            <Trash2 size={13} className="text-muted" /> Удалить ветку
            <span className="ml-auto font-mono text-[10px] text-muted">Del</span>
          </button>
        )}
      </div>
    </aside>
  );
}
