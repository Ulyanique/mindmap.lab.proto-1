import { memo, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import type { LayoutMode } from "../types";
import type { Layout, LNode } from "../lib/layout";
import { LINE_H } from "../lib/layout";
import { fitView, zoomViewAt, type View } from "../features/canvas/viewport";
import { useCanvasGestures, type DropTarget } from "../features/canvas/useCanvasGestures";

export interface CanvasApi {
  fit(): void;
  zoomBy(f: number): void;
  zoomReset(): void;
}

interface Props {
  layout: Layout;
  docId: string;
  layoutMode: LayoutMode;
  selected: string;
  editing: string | null;
  draft: string;
  matches: Set<string> | null;
  currentMatch: string | null;
  apiRef: RefObject<CanvasApi | null>;
  onSelect(id: string): void;
  onEdit(id: string): void;
  onDraft(text: string): void;
  onCommit(mode: "none" | "child"): void;
  onCancel(): void;
  onToggle(id: string): void;
  onAddChild(id: string): void;
  onMove(id: string, target: DropTarget): void;
}

interface NodeProps {
  ln: LNode;
  selected: boolean;
  editing: boolean;
  text: string;
  dim: boolean;
  hit: boolean;
  current: boolean;
  ghost: boolean;
  stable: {
    draft(t: string): void;
    commit(m: "none" | "child"): void;
    cancel(): void;
  };
}

const NodeView = memo(function NodeView({
  ln,
  selected,
  editing,
  text,
  dim,
  hit,
  current,
  ghost,
  stable,
}: NodeProps) {
  const root = ln.depth === 0;
  const border = ln.color ?? "var(--strong)";
  const outerRight = ln.side !== "l";
  const outerPos = outerRight ? { left: "calc(100% + 6px)" } : { right: "calc(100% + 6px)" };
  return (
    <div
      data-node={ln.id}
      role="treeitem"
      aria-label={ln.lines.join(" ") || "Пустой узел"}
      aria-level={ln.depth + 1}
      aria-selected={selected}
      aria-expanded={ln.hasChildren ? !ln.collapsed : undefined}
      tabIndex={selected ? 0 : -1}
      className="absolute box-border cursor-default select-none border"
      style={{
        left: ln.x,
        top: ln.y,
        width: ln.w,
        height: ln.h,
        padding: "6px 11px",
        borderColor: border,
        background: root ? (ln.color ?? "var(--fg)") : "var(--bg)",
        color: root ? (ln.color ? "#fff" : "var(--bg)") : "var(--fg)",
        fontSize: ln.fontSize,
        fontWeight: ln.fontWeight,
        lineHeight: `${LINE_H}px`,
        opacity: dim ? 0.22 : ghost ? 0.35 : 1,
        outline: selected
          ? "2px solid var(--accent)"
          : current
            ? "2px solid var(--accent)"
            : hit
              ? "1px dashed var(--accent)"
              : "none",
        outlineOffset: 2,
      }}
    >
      {editing ? (
        <textarea
          autoFocus
          aria-label={`Текст узла: ${ln.lines.join(" ") || "Пустой узел"}`}
          value={text}
          spellCheck={false}
          onChange={(e) => stable.draft(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => stable.commit("none")}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              stable.commit("none");
            } else if (e.key === "Tab") {
              e.preventDefault();
              stable.commit("child");
            } else if (e.key === "Escape") {
              e.preventDefault();
              stable.cancel();
            }
            e.stopPropagation();
          }}
          className="m-0 block h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none"
          style={{
            font: "inherit",
            lineHeight: `${LINE_H}px`,
            color: "inherit",
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
          }}
        />
      ) : (
        <div style={{ whiteSpace: "pre", overflow: "hidden", height: "100%" }}>
          {ln.lines.join("\n")}
        </div>
      )}

      {ln.hasNote && !editing && (
        <span
          title={ln.note}
          className="absolute"
          style={{ top: -3, right: -3, width: 6, height: 6, background: border }}
        />
      )}

      {ln.collapsed && !editing && (
        <button
          data-action="toggle"
          data-for={ln.id}
          title="Развернуть"
          aria-label={`Развернуть ветку, скрыто узлов: ${ln.hiddenCount}`}
          className="absolute top-1/2 h-11 min-w-11 -translate-y-1/2 border bg-bg px-1 font-mono text-[10px] leading-4 text-fg hover:bg-hover md:h-[18px] md:min-w-[18px]"
          style={{ ...outerPos, borderColor: border, fontWeight: 400 }}
        >
          {ln.hiddenCount}
        </button>
      )}

      {selected && !editing && !ln.collapsed && (
        <button
          data-action="add"
          data-for={ln.id}
          title="Добавить дочерний узел (Tab)"
          aria-label="Добавить дочерний узел"
          className="absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-accent bg-bg text-accent hover:bg-accent hover:text-bg md:h-4 md:w-4"
          style={outerPos}
        >
          <Plus size={11} strokeWidth={2} />
        </button>
      )}
    </div>
  );
});

export default function Canvas(props: Props) {
  const { layout, docId, layoutMode, selected, editing, draft, matches, currentMatch, apiRef } =
    props;
  const el = useRef<HTMLDivElement>(null);
  const [view, setViewState] = useState<View>({ x: 0, y: 0, k: 1 });
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const viewRef = useRef(view);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const propsRef = useRef(props);
  propsRef.current = props;
  const fitMode = useRef(true);

  const setView = (v: View) => {
    viewRef.current = v;
    setViewState(v);
  };
  const gestures = useCanvasGestures({
    containerRef: el,
    layout,
    layoutMode,
    viewRef,
    setView,
    onManualInteraction: () => {
      fitMode.current = false;
    },
    onSelect: props.onSelect,
    onMove: props.onMove,
  });
  const { drag, isUnder } = gestures;

  const stable = useMemo(
    () => ({
      draft: (t: string) => propsRef.current.onDraft(t),
      commit: (m: "none" | "child") => propsRef.current.onCommit(m),
      cancel: () => propsRef.current.onCancel(),
    }),
    [],
  );

  const zoomAt = (factor: number, cx: number, cy: number) => {
    fitMode.current = false;
    setView(zoomViewAt(viewRef.current, factor, { x: cx, y: cy }));
  };

  const fit = () => {
    const container = el.current;
    if (!container) return;
    const { width, height } = container.getBoundingClientRect();
    fitMode.current = true;
    setView(fitView(layoutRef.current.bounds, { width, height }));
  };

  useEffect(() => {
    const container = el.current;
    if (!container) return;
    let frame = 0;
    const observer = new ResizeObserver(([entry]) => {
      setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
      if (fitMode.current) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(fit);
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
    // fit uses refs and stable state setters; observe the mounted canvas once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    apiRef.current = {
      fit,
      zoomBy: (f) => {
        const r = el.current!.getBoundingClientRect();
        zoomAt(f, r.width / 2, r.height / 2);
      },
      zoomReset: () => {
        const r = el.current!.getBoundingClientRect();
        zoomAt(1 / viewRef.current.k, r.width / 2, r.height / 2);
      },
    };
  });

  // вписываем при смене карты / режима раскладки
  useEffect(() => {
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, layoutMode]);

  // держим выбранный узел в поле зрения
  useEffect(() => {
    const n = layout.nodes[selected];
    const c = el.current;
    if (!n || !c) return;
    const active = document.activeElement;
    if (active && c.contains(active) && !(active instanceof HTMLTextAreaElement)) {
      Array.from(c.querySelectorAll<HTMLElement>("[data-node]")).find(
        (item) => item.dataset.node === selected,
      )?.focus({ preventScroll: true });
    }
    const r = c.getBoundingClientRect();
    const v = viewRef.current;
    const m = 56;
    const l = n.x * v.k + v.x;
    const t = n.y * v.k + v.y;
    const rr = l + n.w * v.k;
    const b = t + n.h * v.k;
    let dx = 0;
    let dy = 0;
    if (l < m) dx = m - l;
    else if (rr > r.width - m) dx = Math.max(r.width - m - rr, m - l);
    if (t < m) dy = m - t;
    else if (b > r.height - m) dy = Math.max(r.height - m - b, m - t);
    if (dx || dy) {
      fitMode.current = false;
      setView({ ...v, x: v.x + dx, y: v.y + dy });
    }
  }, [selected, layout, viewport]);

  // колесо: масштаб (мышь/щипок) или панорама (тачпад)
  useEffect(() => {
    const c = el.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const mouseWheel =
        !e.ctrlKey &&
        e.deltaX === 0 &&
        (e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY)));
      if (e.ctrlKey || mouseWheel) {
        const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
        zoomAt(f, e.clientX - r.left, e.clientY - r.top);
      } else {
        fitMode.current = false;
        const v = viewRef.current;
        setView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
      }
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("[data-action]") as HTMLElement | null;
    if (!a) return;
    const id = a.dataset.for!;
    if (a.dataset.action === "toggle") props.onToggle(id);
    if (a.dataset.action === "add") props.onAddChild(id);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-action]") || t.closest("textarea")) return;
    const nodeEl = t.closest("[data-node]") as HTMLElement | null;
    if (nodeEl) props.onEdit(nodeEl.dataset.node!);
    else fit();
  };

  const ghostNode = drag ? layout.nodes[drag.id] : null;
  const tgt = drag?.target ? layout.nodes[drag.target.id] : null;
  const gridK = view.k < 0.5 ? view.k * 48 : view.k * 24;
  const visibleOrder = useMemo(() => {
    if (layout.order.length < 1200 || !viewport.width || !viewport.height) return layout.order;
    const overscan = 240 / view.k;
    const left = -view.x / view.k - overscan;
    const top = -view.y / view.k - overscan;
    const right = (viewport.width - view.x) / view.k + overscan;
    const bottom = (viewport.height - view.y) / view.k + overscan;
    const visible = layout.order.filter((id) => {
      const n = layout.nodes[id];
      return n.x + n.w >= left && n.x <= right && n.y + n.h >= top && n.y <= bottom;
    });
    if (selected && !visible.includes(selected)) visible.push(selected);
    if (drag && !visible.includes(drag.id)) visible.push(drag.id);
    return visible;
  }, [layout, selected, drag?.id, view, viewport]);
  const visibleEdges = useMemo(() => {
    if (layout.edges.length < 1200 || !viewport.width || !viewport.height) return layout.edges;
    const overscan = 240 / view.k;
    const left = -view.x / view.k - overscan;
    const top = -view.y / view.k - overscan;
    const right = (viewport.width - view.x) / view.k + overscan;
    const bottom = (viewport.height - view.y) / view.k + overscan;
    return layout.edges.filter((edge) => {
      const edgeLeft = Math.min(edge.sx, edge.mx, edge.ex);
      const edgeRight = Math.max(edge.sx, edge.mx, edge.ex);
      const edgeTop = Math.min(edge.sy, edge.ey);
      const edgeBottom = Math.max(edge.sy, edge.ey);
      return edgeRight >= left && edgeLeft <= right && edgeBottom >= top && edgeTop <= bottom;
    });
  }, [layout, view, viewport]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={el}
        data-canvas-surface
        tabIndex={-1}
        className="absolute inset-0 touch-none overflow-hidden outline-none"
        style={{
          backgroundImage: "radial-gradient(circle, var(--line) 1px, transparent 1.2px)",
          backgroundSize: `${gridK}px ${gridK}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
          cursor: drag ? "grabbing" : undefined,
        }}
        onPointerDown={gestures.onPointerDown}
        onPointerMove={gestures.onPointerMove}
        onPointerUp={gestures.onPointerUp}
        onPointerCancel={gestures.onPointerCancel}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
      >
        <div
          role="tree"
          aria-label="Интеллект-карта"
          className="absolute left-0 top-0"
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
            transformOrigin: "0 0",
          }}
        >
          <svg
            aria-hidden="true"
            width={1}
            height={1}
            className="pointer-events-none absolute left-0 top-0"
            style={{ overflow: "visible" }}
          >
            {visibleEdges.map((e) => (
              <path
                key={e.id}
                d={`M${e.sx} ${e.sy}H${e.mx}V${e.ey}H${e.ex}`}
                fill="none"
                stroke={e.color ?? "var(--strong)"}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
                opacity={matches && !(matches.has(e.id)) ? 0.25 : 1}
              />
            ))}
          </svg>

          {visibleOrder.map((id) => {
            const ln = layout.nodes[id];
            const isEd = editing === id;
            return (
              <NodeView
                key={id}
                ln={ln}
                selected={selected === id}
                editing={isEd}
                text={isEd ? draft : ""}
                dim={!!matches && !matches.has(id)}
                hit={!!matches && matches.has(id)}
                current={currentMatch === id}
                ghost={!!drag && isUnder(id, drag.id)}
                stable={stable}
              />
            );
          })}

          {drag && ghostNode && (
            <div
              className="pointer-events-none absolute box-border border border-accent bg-bg text-fg"
              style={{
                left: drag.wx - drag.ox,
                top: drag.wy - drag.oy,
                width: ghostNode.w,
                height: ghostNode.h,
                padding: "6px 11px",
                fontSize: ghostNode.fontSize,
                lineHeight: `${LINE_H}px`,
                whiteSpace: "pre",
                overflow: "hidden",
                opacity: 0.9,
              }}
            >
              {ghostNode.lines.join("\n")}
            </div>
          )}

          {drag && tgt && drag.target && (
            <>
              {drag.target.mode === "child" ? (
                <div
                  className="pointer-events-none absolute border-2 border-accent"
                  style={(() => {
                    const half = tgt.depth === 0 && layoutMode === "both";
                    const left = half && drag.target.side !== "l" ? tgt.x + tgt.w / 2 : tgt.x - 4;
                    const width = half ? tgt.w / 2 + 4 : tgt.w + 8;
                    return { left, top: tgt.y - 4, width, height: tgt.h + 8, boxSizing: "border-box" as const };
                  })()}
                />
              ) : (
                <div
                  className="pointer-events-none absolute bg-accent"
                  style={{
                    left: tgt.x,
                    width: tgt.w,
                    height: 2,
                    top: drag.target.mode === "before" ? tgt.y - 6 : tgt.y + tgt.h + 4,
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>

      <div className="absolute bottom-3 right-3 flex items-stretch border border-line bg-bg font-mono text-[11px] text-muted">
        <button
          title="Уменьшить (Ctrl −)"
          aria-label="Уменьшить масштаб"
          className="flex h-11 w-11 items-center justify-center hover:bg-hover hover:text-fg sm:h-7 sm:w-7"
          onClick={() => apiRef.current?.zoomBy(1 / 1.25)}
        >
          <Minus size={13} />
        </button>
        <button
          title="Масштаб 100%"
          aria-label="Сбросить масштаб к 100%"
          className="h-11 w-12 border-x border-line hover:bg-hover hover:text-fg sm:h-7"
          onClick={() => apiRef.current?.zoomReset()}
        >
          {Math.round(view.k * 100)}%
        </button>
        <button
          title="Увеличить (Ctrl +)"
          aria-label="Увеличить масштаб"
          className="flex h-11 w-11 items-center justify-center hover:bg-hover hover:text-fg sm:h-7 sm:w-7"
          onClick={() => apiRef.current?.zoomBy(1.25)}
        >
          <Plus size={13} />
        </button>
        <button
          title="Вписать в экран (Ctrl 0)"
          aria-label="Вписать карту в область"
          className="flex h-11 w-11 items-center justify-center border-l border-line hover:bg-hover hover:text-fg sm:h-7 sm:w-7"
          onClick={() => apiRef.current?.fit()}
        >
          <Maximize size={13} />
        </button>
      </div>
    </div>
  );
}
