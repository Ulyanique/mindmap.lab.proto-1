import type { MapDoc } from "../types";
import { createDoc, fromTree } from "./tree";
import { validateMapDoc } from "./validation";

export interface State {
  docs: Record<string, MapDoc>;
  order: string[];
  activeId: string;
  past: MapDoc[];
  future: MapDoc[];
  lastKey: string | null;
}

export type Action =
  | { type: "apply"; fn: (d: MapDoc) => MapDoc; key?: string; silent?: boolean }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "add"; doc: MapDoc }
  | { type: "open"; id: string }
  | { type: "remove"; id: string };

const KEY = "mindmap:v1";
const LIMIT = 200;

function sample(): MapDoc {
  const doc = fromTree(
    {
      text: "Mind Map",
      children: [
        {
          text: "Структура",
          children: [
            { text: "Tab — дочерний узел", children: [] },
            { text: "Enter — соседний узел", children: [] },
            { text: "Delete — удалить", children: [] },
            { text: "Alt + стрелки — переместить", children: [] },
          ],
        },
        {
          text: "Навигация",
          children: [
            { text: "Стрелки — переход по узлам", children: [] },
            { text: "Колесо — масштаб", children: [] },
            { text: "Перетаскивание фона — панорама", children: [] },
            { text: "Ctrl + 0 — вписать в экран", children: [] },
          ],
        },
        {
          text: "Данные",
          children: [
            { text: "Автосохранение в браузере", children: [] },
            { text: "Экспорт: PNG, SVG, Markdown, JSON", children: [] },
            { text: "Импорт: JSON, Markdown, текст", children: [] },
          ],
        },
        {
          text: "Редактирование",
          children: [
            { text: "F2 или двойной клик", children: [] },
            { text: "Ctrl + Z / Ctrl + Shift + Z", children: [] },
            { text: "Ctrl + C / X / V — ветки целиком", children: [] },
            { text: "Перетащите узел на другой — сменить родителя", children: [] },
          ],
        },
        {
          text: "Поиск и цвет",
          children: [
            { text: "Ctrl + F — поиск", children: [] },
            { text: "1–7 — цвет ветки, 0 — сбросить", children: [] },
          ],
        },
      ],
    },
    "Быстрый старт",
  );
  return doc;
}

export function initState(): State {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const saved: unknown = JSON.parse(raw);
      if (saved && typeof saved === "object" && "docs" in saved && "order" in saved && "activeId" in saved) {
        const record = saved as Record<string, unknown>;
        if (!record.docs || typeof record.docs !== "object" || Array.isArray(record.docs)) {
          throw new Error("Некорректный список карт");
        }
        if (!Array.isArray(record.order) || !record.order.length || !record.order.every((id) => typeof id === "string")) {
          throw new Error("Некорректный порядок карт");
        }
        const storedDocs = record.docs as Record<string, unknown>;
        const order = record.order as string[];
        if (new Set(order).size !== order.length || order.length !== Object.keys(storedDocs).length) {
          throw new Error("Список карт не соответствует порядку");
        }
        const docs: Record<string, MapDoc> = {};
        for (const mapId of order) {
          const doc = validateMapDoc(storedDocs[mapId]);
          if (doc.id !== mapId) throw new Error("Идентификатор карты не совпадает с ключом");
          docs[mapId] = doc;
        }
        if (typeof record.activeId !== "string" || !docs[record.activeId]) {
          throw new Error("Не найдена активная карта");
        }
        return { docs, order, activeId: record.activeId, past: [], future: [], lastKey: null };
      }
      throw new Error("Неизвестный формат сохранённых данных");
    }
  } catch {
    // Оставляем исходный снимок для ручного восстановления, если локальное хранилище позволяет.
    if (raw) {
      try {
        localStorage.setItem(`${KEY}:backup`, raw);
      } catch {
        /* хранилище может быть недоступно или заполнено */
      }
    }
  }
  const d = sample();
  return { docs: { [d.id]: d }, order: [d.id], activeId: d.id, past: [], future: [], lastKey: null };
}

export function persist(s: State): boolean {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ docs: s.docs, order: s.order, activeId: s.activeId }),
    );
    return true;
  } catch {
    return false;
  }
}

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "apply": {
      const cur = s.docs[s.activeId];
      const next = a.fn(cur);
      if (next === cur) return s;
      const docs = { ...s.docs, [s.activeId]: next };
      if (a.silent) return { ...s, docs };
      if (a.key && a.key === s.lastKey) return { ...s, docs, future: [] };
      return {
        ...s,
        docs,
        past: [...s.past, cur].slice(-LIMIT),
        future: [],
        lastKey: a.key ?? null,
      };
    }
    case "undo": {
      if (!s.past.length) return s;
      const prev = s.past[s.past.length - 1];
      const cur = s.docs[s.activeId];
      return {
        ...s,
        docs: { ...s.docs, [s.activeId]: prev },
        past: s.past.slice(0, -1),
        future: [cur, ...s.future],
        lastKey: null,
      };
    }
    case "redo": {
      if (!s.future.length) return s;
      const [next, ...rest] = s.future;
      const cur = s.docs[s.activeId];
      return {
        ...s,
        docs: { ...s.docs, [s.activeId]: next },
        past: [...s.past, cur],
        future: rest,
        lastKey: null,
      };
    }
    case "add":
      return {
        docs: { ...s.docs, [a.doc.id]: a.doc },
        order: [...s.order, a.doc.id],
        activeId: a.doc.id,
        past: [],
        future: [],
        lastKey: null,
      };
    case "open":
      if (!s.docs[a.id] || a.id === s.activeId) return s;
      return { ...s, activeId: a.id, past: [], future: [], lastKey: null };
    case "remove": {
      const docs = { ...s.docs };
      delete docs[a.id];
      let order = s.order.filter((i) => i !== a.id);
      if (!order.length) {
        const d = createDoc();
        docs[d.id] = d;
        order = [d.id];
      }
      const activeId = a.id === s.activeId ? order[Math.max(0, s.order.indexOf(a.id) - 1)] ?? order[0] : s.activeId;
      return {
        docs,
        order,
        activeId,
        past: a.id === s.activeId ? [] : s.past,
        future: a.id === s.activeId ? [] : s.future,
        lastKey: null,
      };
    }
  }
}
