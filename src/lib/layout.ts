import type { MapDoc } from "../types";

export const LINE_H = 18;
export const GAP_X = 48;
export const GAP_Y = 10;
const MAX_INNER = 240;
const MIN_W = 56;
export const FONT_FAMILY =
  'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export interface LNode {
  id: string;
  parent: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  cy: number;
  lines: string[];
  side: "l" | "r" | "c";
  depth: number;
  color: string | null;
  hasChildren: boolean;
  collapsed: boolean;
  hiddenCount: number;
  hasNote: boolean;
  note: string;
  fontSize: number;
  fontWeight: number;
}

export interface LEdge {
  id: string;
  sx: number;
  sy: number;
  mx: number;
  ex: number;
  ey: number;
  color: string | null;
}

export interface Layout {
  nodes: Record<string, LNode>;
  order: string[];
  edges: LEdge[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();

function textWidth(text: string, font: string) {
  const key = font + "|" + text;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (!ctx) ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = font;
  const w = ctx.measureText(text).width;
  if (cache.size > 8000) cache.clear();
  cache.set(key, w);
  return w;
}

function wrapText(text: string, font: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    if (!para) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of para.split(" ")) {
      const cand = line ? line + " " + word : word;
      if (textWidth(cand, font) <= maxW) {
        line = cand;
        continue;
      }
      if (line) {
        out.push(line);
        line = "";
      }
      if (textWidth(word, font) <= maxW) {
        line = word;
        continue;
      }
      let chunk = "";
      for (const ch of word) {
        if (chunk && textWidth(chunk + ch, font) > maxW) {
          out.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      line = chunk;
    }
    out.push(line);
  }
  return out.length ? out : [""];
}

export const fontFor = (depth: number) =>
  depth === 0
    ? { size: 14, weight: 600 }
    : depth === 1
      ? { size: 13, weight: 500 }
      : { size: 13, weight: 400 };

export function computeLayout(
  doc: MapDoc,
  override?: { id: string; text: string },
): Layout {
  const nodes: Record<string, LNode> = {};
  const order: string[] = [];
  const edges: LEdge[] = [];
  const size: Record<string, { w: number; h: number; lines: string[]; depth: number }> = {};
  const sh: Record<string, number> = {};
  const kids = (id: string) => (doc.nodes[id].collapsed ? [] : doc.nodes[id].children);

  const countDesc = (id: string): number =>
    doc.nodes[id].children.reduce((a, c) => a + 1 + countDesc(c), 0);

  const measure = (id: string, depth: number) => {
    const n = doc.nodes[id];
    const text = override && override.id === id ? override.text : n.text;
    const f = fontFor(depth);
    const font = `${f.weight} ${f.size}px ${FONT_FAMILY}`;
    const lines = wrapText(text, font, MAX_INNER);
    const tw = Math.max(0, ...lines.map((l) => textWidth(l, font)));
    size[id] = {
      w: Math.max(MIN_W, Math.ceil(tw) + 26),
      h: lines.length * LINE_H + 14,
      lines,
      depth,
    };
    const ks = kids(id);
    ks.forEach((c) => measure(c, depth + 1));
    const total = ks.reduce((a, c) => a + sh[c], 0) + GAP_Y * Math.max(0, ks.length - 1);
    sh[id] = Math.max(size[id].h, total);
  };

  const put = (
    id: string,
    x: number,
    cy: number,
    side: "l" | "r" | "c",
    parentColor: string | null,
  ) => {
    const n = doc.nodes[id];
    const s = size[id];
    const f = fontFor(s.depth);
    const color = n.color ?? parentColor;
    nodes[id] = {
      id,
      parent: n.parent,
      x,
      y: cy - s.h / 2,
      w: s.w,
      h: s.h,
      cy,
      lines: s.lines,
      side,
      depth: s.depth,
      color,
      hasChildren: n.children.length > 0,
      collapsed: !!n.collapsed && n.children.length > 0,
      hiddenCount: n.collapsed ? countDesc(id) : 0,
      hasNote: !!n.note,
      note: n.note ?? "",
      fontSize: f.size,
      fontWeight: f.weight,
    };
    order.push(id);
    if (side !== "c") group(id, kids(id), side);
  };

  const group = (pid: string, ids: string[], side: "l" | "r") => {
    if (!ids.length) return;
    const p = nodes[pid];
    const total = ids.reduce((a, c) => a + sh[c], 0) + GAP_Y * (ids.length - 1);
    let cursor = p.cy - total / 2;
    for (const c of ids) {
      const cy = cursor + sh[c] / 2;
      const w = size[c].w;
      const x = side === "r" ? p.x + p.w + GAP_X : p.x - GAP_X - w;
      put(c, x, cy, side, p.color);
      const cn = nodes[c];
      const sx = side === "r" ? p.x + p.w : p.x;
      const ex = side === "r" ? cn.x : cn.x + cn.w;
      edges.push({
        id: c,
        sx,
        sy: p.cy,
        mx: sx + (side === "r" ? GAP_X / 2 : -GAP_X / 2),
        ex,
        ey: cn.cy,
        color: cn.color,
      });
      cursor += sh[c] + GAP_Y;
    }
  };

  const rootId = doc.root;
  measure(rootId, 0);
  const rs = size[rootId];
  // корень: ставим без детей, затем размещаем группы по сторонам
  put(rootId, -rs.w / 2, 0, "c", null);
  const all = kids(rootId);
  const left = doc.layout === "both" ? all.filter((c) => doc.nodes[c].side === "l") : [];
  const right = all.filter((c) => !left.includes(c));
  group(rootId, right, "r");
  group(rootId, left, "l");

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const id of order) {
    const n = nodes[id];
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.w);
    maxY = Math.max(maxY, n.y + n.h);
  }
  return { nodes, order, edges, bounds: { minX, minY, maxX, maxY } };
}
