import type { MapDoc } from "../types";
import { FONT_FAMILY, LINE_H, type Layout } from "./layout";
import { parseOutline } from "./outline";
import { fromTree, uid } from "./tree";
import { MAX_IMPORT_BYTES, validateMapDoc, validateTreeData } from "./validation";

export const THEMES = {
  light: { bg: "#ffffff", fg: "#0a0a0a", strong: "#404040" },
  dark: { bg: "#0b0b0b", fg: "#ededed", strong: "#a3a3a3" },
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function layoutToSVG(layout: Layout, theme: "light" | "dark") {
  const t = THEMES[theme];
  const pad = 40;
  const { minX, minY, maxX, maxY } = layout.bounds;
  const w = Math.ceil(maxX - minX + pad * 2);
  const h = Math.ceil(maxY - minY + pad * 2);
  const ox = pad - minX;
  const oy = pad - minY;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family='${FONT_FAMILY.replace(/"/g, "&quot;")}'>`,
  );
  parts.push(`<rect width="${w}" height="${h}" fill="${t.bg}"/>`);
  for (const e of layout.edges) {
    parts.push(
      `<path d="M${e.sx + ox} ${e.sy + oy}H${e.mx + ox}V${e.ey + oy}H${e.ex + ox}" fill="none" stroke="${e.color ?? t.strong}" stroke-width="1"/>`,
    );
  }
  for (const id of layout.order) {
    const n = layout.nodes[id];
    const root = n.depth === 0;
    // Layout colors normally come from the palette, but keep SVG output safe even
    // when callers pass a manually constructed Layout.
    const safeColor = typeof n.color === "string" && /^#[0-9a-f]{6}$/i.test(n.color) ? n.color : null;
    const stroke = safeColor ?? t.strong;
    const fill = root ? (safeColor ?? t.fg) : t.bg;
    const txt = root ? (safeColor ? "#ffffff" : t.bg) : t.fg;
    parts.push(
      `<rect x="${n.x + ox + 0.5}" y="${n.y + oy + 0.5}" width="${n.w - 1}" height="${n.h - 1}" fill="${fill}" stroke="${stroke}"/>`,
    );
    n.lines.forEach((l, i) => {
      parts.push(
        `<text x="${n.x + ox + 12}" y="${n.y + oy + 7 + LINE_H * i + LINE_H / 2}" dominant-baseline="central" font-size="${n.fontSize}" font-weight="${n.fontWeight}" fill="${txt}" xml:space="preserve">${esc(l)}</text>`,
      );
    });
  }
  parts.push("</svg>");
  return { svg: parts.join(""), width: w, height: h };
}

export function download(data: Blob | string, filename: string, type = "text/plain") {
  const blob = typeof data === "string" ? new Blob([data], { type }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function svgToPngBlob(svg: string, w: number, h: number, bg: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const scale = Math.min(2, 8000 / Math.max(w, h));
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      const g = c.getContext("2d")!;
      g.fillStyle = bg;
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("img"));
    };
    img.src = url;
  });
}

export const safeName = (s: string) => s.trim().replace(/[\\/:*?"<>|]+/g, "_") || "mindmap";

export function docToJSON(doc: MapDoc) {
  return JSON.stringify({ format: "mindmap", version: 1, ...doc }, null, 2);
}

/** Разбор файла: JSON карты, JSON-дерево, Markdown или текст */
export function parseImport(text: string, filename: string): MapDoc {
  if (new TextEncoder().encode(text).byteLength > MAX_IMPORT_BYTES) {
    throw new Error("Файл превышает допустимый размер 10 МБ");
  }
  const base = filename.replace(/\.[^.]+$/, "") || "Импорт";
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    const j: unknown = JSON.parse(trimmed);
    if (j && typeof j === "object" && "nodes" in j && "root" in j) {
      const record = j as Record<string, unknown>;
      const candidate = {
        ...record,
        id: uid(),
        name: typeof record.name === "string" ? record.name : base,
        layout: record.layout === "right" ? "right" : "both",
        updated: Date.now(),
      };
      return validateMapDoc(candidate);
    }
    if (j && typeof j === "object" && "text" in j && "children" in j) {
      return fromTree(validateTreeData(j), base);
    }
    throw new Error("Неизвестный формат JSON");
  }
  const forest = parseOutline(text);
  if (!forest.length) throw new Error("Файл пуст");
  const tree = forest.length === 1 ? forest[0] : { text: base, children: forest };
  return fromTree(validateTreeData(tree), base);
}
