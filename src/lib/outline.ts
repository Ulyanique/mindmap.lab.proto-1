import type { MapDoc, TreeData } from "../types";
import { toTree } from "./tree";

/** Дерево -> текстовый список с отступами (для буфера обмена) */
export function treeToOutline(tree: TreeData, depth = 0): string {
  const pad = "  ".repeat(depth);
  const text = tree.text.replace(/\n/g, " ");
  return [`${pad}- ${text}`, ...tree.children.map((c) => treeToOutline(c, depth + 1))].join("\n");
}

export function docToMarkdown(doc: MapDoc): string {
  const t = toTree(doc, doc.root);
  const lines = [`# ${t.text.replace(/\n/g, " ")}`, ""];
  const walk = (n: TreeData, depth: number) => {
    lines.push(`${"  ".repeat(depth)}- ${n.text.replace(/\n/g, " ")}`);
    n.children.forEach((c) => walk(c, depth + 1));
  };
  t.children.forEach((c) => walk(c, 0));
  return lines.join("\n") + "\n";
}

/**
 * Разбирает Markdown / текст с отступами в лес деревьев.
 * Поддерживает заголовки (#), маркеры (-, *, +, 1.) и отступы (пробелы/табы).
 */
export function parseOutline(src: string): TreeData[] {
  const raw = src.replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
  const forest: TreeData[] = [];
  const stack: TreeData[] = []; // stack[level] = последний узел уровня
  let base = 0;
  let indents: number[] = [];

  for (const line of raw) {
    let level: number;
    let text: string;
    const h = /^(#{1,6})\s+(.*)$/.exec(line.trim());
    if (h && !/^\s/.test(line)) {
      level = h[1].length - 1;
      base = level + 1;
      indents = [];
      text = h[2];
    } else {
      const m = /^([ \t]*)(?:[-*+•]|\d+[.)])?\s*(.*)$/.exec(line)!;
      const width = m[1].replace(/\t/g, "    ").length;
      while (indents.length && indents[indents.length - 1] > width) indents.pop();
      if (!indents.length || indents[indents.length - 1] < width) indents.push(width);
      level = base + indents.length - 1;
      text = m[2];
    }
    text = text.replace(/\s+#+\s*$/, "").trim();
    if (!text) continue;
    level = Math.max(0, Math.min(level, stack.length));
    const node: TreeData = { text, children: [] };
    if (level === 0) forest.push(node);
    else stack[level - 1].children.push(node);
    stack.length = level;
    stack[level] = node;
  }
  return forest;
}
