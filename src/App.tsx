import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import Canvas, { type CanvasApi } from "./components/Canvas";
import TopBar, { type ExportKind } from "./components/TopBar";
import Sidebar from "./components/Sidebar";
import Inspector from "./components/Inspector";
import HelpModal from "./components/HelpModal";
import ContextMenu, { type ContextMenuEntry } from "./components/ContextMenu";
import MobileActionBar from "./components/MobileActionBar";
import { COLORS, type LayoutMode, type MapDoc, type Side, type TreeData } from "./types";
import { initState, persist, reducer } from "./lib/store";
import {
  addChild,
  addSibling,
  allIdsDFS,
  createDoc,
  deleteNode,
  duplicateNode,
  insertTree,
  maxDepth,
  moveNode,
  pathTo,
  revealNode,
  toTree,
  uid,
  updateNode,
} from "./lib/tree";
import { computeLayout } from "./lib/layout";
import { docToMarkdown, parseOutline, treeToOutline } from "./lib/outline";
import {
  docToJSON,
  download,
  layoutToSVG,
  parseImport,
  safeName,
  svgToPngBlob,
  THEMES,
} from "./lib/exporters";

type ContextTarget =
  | { kind: "node"; id: string }
  | { kind: "canvas" }
  | { kind: "map"; id: string };
interface ContextMenuState {
  target: ContextTarget;
  x: number;
  y: number;
  key: string;
}

interface EditState {
  id: string;
  text: string;
  orig: string;
  isNew: boolean;
  parentId: string | null;
}

interface Prefs {
  theme: "light" | "dark";
  sidebar: boolean;
  inspector: boolean;
}

const PREFS_KEY = "mindmap:prefs";

function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null");
    if (p) return { theme: p.theme === "dark" ? "dark" : "light", sidebar: !!p.sidebar, inspector: !!p.inspector };
  } catch {
    /* ignore */
  }
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  return { theme: dark ? "dark" : "light", sidebar: true, inspector: false };
}

function findMatches(doc: MapDoc, q: string): string[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  return allIdsDFS(doc).filter((id) => {
    const n = doc.nodes[id];
    return n.text.toLowerCase().includes(s) || (n.note ?? "").toLowerCase().includes(s);
  });
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initState);
  const doc = state.docs[state.activeId];
  const [selected, setSelected] = useState(doc.root);
  const [edit, setEdit] = useState<EditState | null>(null);
  const editRef = useRef<EditState | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [search, setSearch] = useState({ open: false, q: "", idx: 0 });
  const [help, setHelp] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const contextReturnFocus = useRef<HTMLElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error">("saved");
  const canvasApi = useRef<CanvasApi | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const clip = useRef<{ text: string; tree: TreeData } | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  const setEditBoth = (v: EditState | null) => {
    editRef.current = v;
    setEdit(v);
  };

  const flash = (msg: string) => {
    setNotice(msg);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const apply = (fn: (d: MapDoc) => MapDoc, key?: string, silent?: boolean) =>
    dispatch({ type: "apply", fn, key, silent });

  // ---------- производные данные ----------
  const layout = useMemo(
    () => computeLayout(doc, edit ? { id: edit.id, text: edit.text } : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc, edit?.id, edit?.text],
  );

  const matchList = useMemo(
    () => (search.open ? findMatches(doc, search.q) : []),
    [doc, search.open, search.q],
  );
  const matchSet = useMemo(
    () => (search.open && search.q.trim() ? new Set(matchList) : null),
    [matchList, search.open, search.q],
  );

  // ---------- эффекты ----------
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Настройки не блокируют работу редактора, если хранилище недоступно.
    }
  }, [prefs]);

  useEffect(() => {
    setSaveStatus("saving");
    const t = window.setTimeout(() => setSaveStatus(persist(state) ? "saved" : "error"), 350);
    return () => window.clearTimeout(t);
  }, [state.docs, state.order, state.activeId]);

  useEffect(() => {
    setEditBoth(null);
    setSearch({ open: false, q: "", idx: 0 });
  }, [state.activeId]);

  // выбранный узел всегда должен существовать и быть видимым
  useEffect(() => {
    if (!doc.nodes[selected]) {
      setSelected(doc.root);
    } else if (!layout.nodes[selected]) {
      let cur = doc.nodes[selected];
      while (cur.parent && !layout.nodes[cur.id]) cur = doc.nodes[cur.parent];
      setSelected(cur.id);
    }
  }, [doc, layout, selected]);

  // ---------- операции ----------
  const undo = () => {
    if (editRef.current) return;
    dispatch({ type: "undo" });
  };
  const redo = () => {
    if (editRef.current) return;
    dispatch({ type: "redo" });
  };

  const startEdit = (id: string) => {
    const n = doc.nodes[id];
    if (!n) return;
    setSelected(id);
    setEditBoth({ id, text: n.text, orig: n.text, isNew: false, parentId: n.parent });
  };

  const addChildAndEdit = (parentId: string) => {
    const id = uid();
    apply((d) => addChild(d, parentId, { id })[0], `new:${id}`);
    setSelected(id);
    setEditBoth({ id, text: "", orig: "", isNew: true, parentId });
  };

  const addSiblingAndEdit = (id: string, after: boolean) => {
    const n = doc.nodes[id];
    if (!n.parent) return addChildAndEdit(id);
    const nid = uid();
    apply((d) => addSibling(d, id, after, nid)[0], `new:${nid}`);
    setSelected(nid);
    setEditBoth({ id: nid, text: "", orig: "", isNew: true, parentId: n.parent });
  };

  const commit = (mode: "none" | "child") => {
    const e = editRef.current;
    if (!e) return;
    setEditBoth(null);
    const text = e.text.replace(/\s+$/, "");
    if (!text.trim()) {
      if (e.isNew) {
        dispatch({ type: "undo" });
        if (e.parentId) setSelected(e.parentId);
      }
      return;
    }
    if (text !== e.orig) {
      apply((d) => updateNode(d, e.id, { text }), e.isNew ? `new:${e.id}` : undefined);
    }
    if (mode === "child") addChildAndEdit(e.id);
  };

  const cancelEdit = () => {
    const e = editRef.current;
    if (!e) return;
    setEditBoth(null);
    if (e.isNew) {
      dispatch({ type: "undo" });
      if (e.parentId) setSelected(e.parentId);
    }
  };

  const removeNode = (id: string) => {
    if (id === doc.root) return;
    const [, next] = deleteNode(doc, id);
    apply((d) => deleteNode(d, id)[0]);
    setSelected(next);
  };

  const toggleNode = (id: string) => {
    const n = doc.nodes[id];
    if (!n || !n.children.length) return;
    apply((d) => updateNode(d, id, { collapsed: !d.nodes[id].collapsed }));
    if (!n.collapsed) {
      // сворачиваем: если выбран потомок — переносим выбор на узел
      let cur = doc.nodes[selected];
      while (cur) {
        if (cur.id === id) {
          setSelected(id);
          break;
        }
        cur = cur.parent ? doc.nodes[cur.parent] : (undefined as never);
      }
    }
  };

  const moveTo = (id: string, t: { id: string; mode: "child" | "before" | "after"; side?: Side }) => {
    apply((d) => {
      if (t.mode === "child") return moveNode(d, id, t.id, undefined, t.side);
      const tn = d.nodes[t.id];
      const pid = tn.parent!;
      const idx = d.nodes[pid].children.indexOf(t.id) + (t.mode === "after" ? 1 : 0);
      return moveNode(d, id, pid, idx, tn.side);
    });
    setSelected(id);
  };

  const sameSideSiblings = (id: string) => {
    const n = doc.nodes[id];
    if (!n.parent) return [id];
    const p = doc.nodes[n.parent];
    if (p.id !== doc.root || doc.layout !== "both") return p.children;
    return p.children.filter((c) => (doc.nodes[c].side ?? "r") === (n.side ?? "r"));
  };

  const reorder = (dir: -1 | 1, id = selected) => {
    const n = doc.nodes[id];
    if (!n?.parent) return;
    const siblings = sameSideSiblings(id);
    const neighbor = siblings[siblings.indexOf(id) + dir];
    if (!neighbor) return;
    const targetIndex = doc.nodes[n.parent].children.indexOf(neighbor);
    apply((d) => moveNode(d, id, n.parent!, dir < 0 ? targetIndex : targetIndex + 1));
    setSelected(id);
  };

  const indent = (id = selected) => {
    const n = doc.nodes[id];
    if (!n?.parent) return;
    const siblings = sameSideSiblings(id);
    const previous = siblings[siblings.indexOf(id) - 1];
    if (previous) {
      apply((d) => moveNode(d, id, previous));
      setSelected(id);
    }
  };

  const outdent = (id = selected) => {
    const n = doc.nodes[id];
    if (!n?.parent) return;
    const parent = doc.nodes[n.parent];
    if (!parent.parent) return;
    const grandparent = doc.nodes[parent.parent];
    apply((d) => moveNode(d, id, grandparent.id, grandparent.children.indexOf(parent.id) + 1, parent.side));
    setSelected(id);
  };

  const setColor = (color: string | undefined, id = selected) =>
    apply((d) => updateNode(d, id, { color }));

  const navigate = (key: string) => {
    const ln = layout.nodes[selected];
    if (!ln) return;
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const toward = key === "ArrowRight" ? "r" : "l";
      if (ln.side === "c" || ln.side === toward) {
        const n = doc.nodes[selected];
        if (!n.children.length) return;
        if (n.collapsed) return toggleNode(selected);
        const kids = n.children.filter((c) => layout.nodes[c] && (ln.side !== "c" || layout.nodes[c].side === toward));
        if (kids.length) setSelected(kids[Math.floor((kids.length - 1) / 2)]);
      } else if (ln.parent) {
        setSelected(ln.parent);
      }
      return;
    }
    const same = layout.order
      .filter((id) => layout.nodes[id].depth === ln.depth && layout.nodes[id].side === ln.side)
      .sort((a, b) => layout.nodes[a].cy - layout.nodes[b].cy);
    const i = same.indexOf(selected);
    const next = same[i + (key === "ArrowDown" ? 1 : -1)];
    if (next) setSelected(next);
  };

  const revealAndSelect = (id: string) => {
    apply((d) => revealNode(d, id), undefined, true);
    setSelected(id);
  };

  // ---------- буфер обмена ----------
  const doCopy = (cut: boolean, id = selected) => {
    const tree = toTree(doc, id);
    const text = treeToOutline(tree);
    clip.current = { text, tree };
    navigator.clipboard?.writeText(text).catch(() => undefined);
    flash(cut ? "Вырезано" : "Скопировано");
    if (cut && id !== doc.root) removeNode(id);
  };

  const doPaste = (text: string, parentId = selected) => {
    const forest =
      clip.current && clip.current.text === text ? [clip.current.tree] : parseOutline(text);
    if (!forest.length) return;
    let cur = doc;
    const ids: string[] = [];
    forest.forEach((tree) => {
      const [nextDoc, id] = insertTree(cur, parentId, tree);
      cur = nextDoc;
      ids.push(id);
    });
    apply(() => cur);
    setSelected(ids[0]);
    flash(`Вставлено узлов: ${forest.length}`);
  };

  const pasteFromClipboard = async (parentId = selected) => {
    try {
      const text = await navigator.clipboard?.readText();
      if (text) doPaste(text, parentId);
      else flash("Буфер обмена пуст");
    } catch {
      flash("Нет доступа к буферу обмена");
    }
  };

  // ---------- поиск ----------
  const openSearch = () => setSearch((s) => ({ ...s, open: true }));
  const closeSearch = () => setSearch({ open: false, q: "", idx: 0 });
  const onSearchInput = (q: string) => {
    const list = findMatches(doc, q);
    setSearch({ open: true, q, idx: 0 });
    if (list[0]) revealAndSelect(list[0]);
  };
  const stepMatch = (dir: 1 | -1) => {
    if (!matchList.length) return;
    const idx = (search.idx + dir + matchList.length) % matchList.length;
    setSearch((s) => ({ ...s, idx }));
    revealAndSelect(matchList[idx]);
  };

  // ---------- файлы ----------
  const doExport = async (kind: ExportKind, targetDoc = doc, targetTheme = prefs.theme) => {
    const name = safeName(targetDoc.name);
    try {
      if (kind === "json") download(docToJSON(targetDoc), `${name}.mindmap.json`, "application/json");
      else if (kind === "md") download(docToMarkdown(targetDoc), `${name}.md`, "text/markdown");
      else {
        const { svg, width, height } = layoutToSVG(computeLayout(targetDoc), targetTheme);
        if (kind === "svg") download(svg, `${name}.svg`, "image/svg+xml");
        else {
          const blob = await svgToPngBlob(svg, width, height, THEMES[targetTheme].bg);
          download(blob, `${name}.png`);
        }
      }
      flash(`Экспортировано: ${kind.toUpperCase()}`);
    } catch {
      flash("Ошибка экспорта");
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const d = parseImport(await f.text(), f.name);
      dispatch({ type: "add", doc: d });
      flash(`Импортировано: ${d.name}`);
    } catch (e) {
      flash(e instanceof Error ? `Ошибка импорта: ${e.message}` : "Ошибка импорта");
    }
  };

  // ---------- клавиатура ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      if (t.closest("aside [role='treeitem']") && !mod && e.key !== "?" && e.key !== "F1") return;
      if (t.closest("button") && !mod) return;
      if (help || e.isComposing) return;

      if (mod) {
        switch (e.code) {
          case "KeyZ":
            e.preventDefault();
            return e.shiftKey ? redo() : undo();
          case "KeyY":
            e.preventDefault();
            return redo();
          case "KeyF":
            e.preventDefault();
            return openSearch();
          case "KeyD": {
            e.preventDefault();
            if (selected === doc.root) return;
            const [nd, id] = duplicateNode(doc, selected);
            apply(() => nd);
            return setSelected(id);
          }
          case "KeyC":
            return doCopy(false);
          case "KeyX":
            return doCopy(true);
          case "KeyB":
            e.preventDefault();
            return setPrefs((p) => ({ ...p, sidebar: !p.sidebar }));
          case "KeyI":
            e.preventDefault();
            return setPrefs((p) => ({ ...p, inspector: !p.inspector }));
          case "KeyS": {
            e.preventDefault();
            const ok = persist(state);
            setSaveStatus(ok ? "saved" : "error");
            return flash(ok ? "Сохранено" : "Не удалось сохранить: хранилище недоступно или заполнено");
          }
          case "Digit0":
          case "Numpad0":
            e.preventDefault();
            return canvasApi.current?.fit();
          case "Equal":
          case "NumpadAdd":
            e.preventDefault();
            return canvasApi.current?.zoomBy(1.25);
          case "Minus":
          case "NumpadSubtract":
            e.preventDefault();
            return canvasApi.current?.zoomBy(1 / 1.25);
        }
        return;
      }

      const n = doc.nodes[selected];
      if (!n) return;

      if (/^(Digit|Numpad)[0-7]$/.test(e.code) && !e.altKey && !e.shiftKey) {
        const i = Number(e.code.slice(-1));
        return setColor(i === 0 ? undefined : COLORS[i - 1].value);
      }

      switch (e.key) {
        case "Tab":
          e.preventDefault();
          return addChildAndEdit(selected);
        case "Enter":
          e.preventDefault();
          return addSiblingAndEdit(selected, !e.shiftKey);
        case "F2":
          e.preventDefault();
          return startEdit(selected);
        case "Delete":
        case "Backspace":
          e.preventDefault();
          return removeNode(selected);
        case " ":
          e.preventDefault();
          return toggleNode(selected);
        case "Home":
          e.preventDefault();
          return setSelected(doc.root);
        case "Escape":
          if (search.open) closeSearch();
          return;
        case "F1":
        case "?":
          e.preventDefault();
          return setHelp(true);
        case "ArrowUp":
        case "ArrowDown":
        case "ArrowLeft":
        case "ArrowRight":
          e.preventDefault();
          if (e.altKey) {
            if (e.key === "ArrowUp") return reorder(-1);
            if (e.key === "ArrowDown") return reorder(1);
            if (e.key === "ArrowRight") return indent();
            return outdent();
          }
          return navigate(e.key);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || help) return;
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      e.preventDefault();
      doPaste(text);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  });

  // ---------- карты ----------
  const docsList = state.order.map((id) => state.docs[id]);
  const newMap = () =>
    dispatch({ type: "add", doc: createDoc(`Карта ${state.order.length + 1}`) });
  const dupMap = (id: string) => {
    const src = state.docs[id];
    dispatch({
      type: "add",
      doc: { ...src, id: uid(), name: `${src.name} (копия)`, updated: Date.now() },
    });
  };
  const delMap = (id: string) => {
    if (window.confirm(`Удалить карту «${state.docs[id].name}»?`)) dispatch({ type: "remove", id });
  };
  const toggleSidebar = () =>
    setPrefs((p) => {
      const sidebar = !p.sidebar;
      const isMobile = window.innerWidth < 768;
      return { ...p, sidebar, ...(isMobile && sidebar ? { inspector: false } : {}) };
    });
  const toggleInspector = () =>
    setPrefs((p) => {
      const inspector = !p.inspector;
      const isMobile = window.innerWidth < 768;
      return { ...p, inspector, ...(isMobile && inspector ? { sidebar: false } : {}) };
    });
  const contextSequence = useRef(0);
  const openContextMenu = (
    target: ContextTarget,
    x: number,
    y: number,
    restoreTo: HTMLElement | null,
  ) => {
    if (target.kind === "node") setSelected(target.id);
    contextReturnFocus.current = restoreTo;
    contextSequence.current += 1;
    setContextMenu({ target, x, y, key: `${target.kind}-${contextSequence.current}` });
  };
  const closeContextMenu = (restoreFocus = false) => {
    setContextMenu(null);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        const target = contextReturnFocus.current;
        if (target?.isConnected) target.focus({ preventScroll: true });
      });
    }
  };
  const onRootContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-context-menu]") || target.closest("input, textarea, [contenteditable='true']")) return;
    const mapId = target.closest<HTMLElement>("[data-map-id]")?.dataset.mapId;
    if (mapId) {
      event.preventDefault();
      const mapRow = target.closest<HTMLElement>("[data-map-id]");
      return openContextMenu({ kind: "map", id: mapId }, event.clientX, event.clientY, mapRow?.querySelector<HTMLElement>("button") ?? mapRow);
    }
    const nodeElement = target.closest<HTMLElement>("[data-node], [data-outline-node]");
    const nodeId = nodeElement?.dataset.node ?? nodeElement?.dataset.outlineNode;
    if (nodeId && doc.nodes[nodeId]) {
      event.preventDefault();
      return openContextMenu({ kind: "node", id: nodeId }, event.clientX, event.clientY, target.closest<HTMLElement>("[data-node], [data-outline-node]"));
    }
    if (target.closest("[data-canvas-surface]")) {
      event.preventDefault();
      openContextMenu({ kind: "canvas" }, event.clientX, event.clientY, target.closest<HTMLElement>("[data-canvas-surface]"));
    }
  };
  const onRootKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (active?.closest("input, textarea, [contenteditable='true']")) return;
    const mapId = active?.closest<HTMLElement>("[data-map-id]")?.dataset.mapId;
    const nodeEl = active?.closest<HTMLElement>("[data-node], [data-outline-node]");
    const nodeId = nodeEl?.dataset.node ?? nodeEl?.dataset.outlineNode;
    const rect = active?.getBoundingClientRect();
    if (mapId) {
      event.preventDefault();
      openContextMenu({ kind: "map", id: mapId }, rect?.left ?? 8, rect?.bottom ?? 8, active);
    } else if (nodeId && doc.nodes[nodeId]) {
      event.preventDefault();
      openContextMenu({ kind: "node", id: nodeId }, rect?.left ?? 8, rect?.bottom ?? 8, active);
    }
  };

  const contextNodeId = contextMenu?.target.kind === "node" ? contextMenu.target.id : null;
  const contextNode = contextNodeId ? doc.nodes[contextNodeId] : null;
  const contextMapId = contextMenu?.target.kind === "map" ? contextMenu.target.id : state.activeId;
  const contextMap = state.docs[contextMapId] ?? doc;
  const openInspectorFor = (id: string) => {
    setSelected(id);
    setPrefs((p) => ({ ...p, inspector: true, ...(window.innerWidth < 768 ? { sidebar: false } : {}) }));
  };
  const renameMap = (id: string) => {
    if (id !== state.activeId) dispatch({ type: "open", id });
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>('input[aria-label="Название карты"]');
      input?.focus();
      input?.select();
    });
  };
  const contextItems: ContextMenuEntry[] = (() => {
    if (!contextMenu) return [];
    if (contextMenu.target.kind === "map") {
      const id = contextMenu.target.id;
      return [
        { label: "Открыть эту карту", action: () => dispatch({ type: "open", id }) },
        { label: "Переименовать карту", action: () => renameMap(id) },
        { label: "Дублировать карту", action: () => dupMap(id) },
        { label: "Экспортировать карту", children: [
          { label: "Изображение PNG", action: () => doExport("png", contextMap) },
          { label: "Вектор SVG", action: () => doExport("svg", contextMap) },
          { label: "Структура Markdown", action: () => doExport("md", contextMap) },
          { label: "Карта JSON", action: () => doExport("json", contextMap) },
        ] },
        { separator: true },
        { label: "Удалить карту", action: () => delMap(id) },
        { label: "Новая карта", action: newMap },
        { label: "Импортировать карту…", action: () => fileInput.current?.click() },
      ];
    }

    const id = contextNodeId ?? doc.root;
    const node = doc.nodes[id];
    const rootNode = id === doc.root;
    const siblings = sameSideSiblings(id);
    const siblingIndex = siblings.indexOf(id);
    const nodeItems: ContextMenuEntry[] = contextNode ? [
      { label: "Редактировать текст", action: () => startEdit(id), shortcut: "F2" },
      { label: rootNode ? "Добавить главную ветвь" : "Добавить дочерний узел", action: () => addChildAndEdit(id), shortcut: "Tab" },
      ...(!rootNode ? [{ label: "Добавить соседний узел", action: () => addSiblingAndEdit(id, true), shortcut: "Enter" } satisfies ContextMenuEntry] : []),
      ...(node.children.length ? [{ label: node.collapsed ? "Развернуть ветку" : "Свернуть ветку", action: () => toggleNode(id), shortcut: "Space" } satisfies ContextMenuEntry] : []),
      { separator: true },
      {
        label: "Действия с узлом",
        children: [
          { label: "Дублировать ветку", action: () => {
            if (rootNode) return;
            const [nextDoc, duplicateId] = duplicateNode(doc, id);
            apply(() => nextDoc);
            setSelected(duplicateId);
          }, shortcut: "Ctrl+D", disabled: rootNode },
          { label: "Копировать ветку", action: () => doCopy(false, id), shortcut: "Ctrl+C" },
          { label: "Вырезать ветку", action: () => doCopy(true, id), shortcut: "Ctrl+X", disabled: rootNode },
          { label: "Вставить как дочерние узлы", action: () => void pasteFromClipboard(id), shortcut: "Ctrl+V" },
          { separator: true },
          { label: "Переместить выше", action: () => reorder(-1, id), disabled: rootNode || siblingIndex <= 0 },
          { label: "Переместить ниже", action: () => reorder(1, id), disabled: rootNode || siblingIndex < 0 || siblingIndex >= siblings.length - 1 },
          { label: "Вложить в предыдущий узел", action: () => indent(id), disabled: rootNode || siblingIndex <= 0 },
          { label: "Вынести на уровень выше", action: () => outdent(id), disabled: rootNode || !node.parent || !doc.nodes[node.parent]?.parent },
          { separator: true },
          { label: "Удалить ветку", action: () => removeNode(id), shortcut: "Del", disabled: rootNode },
        ],
      },
      {
        label: "Цвет и свойства",
        children: [
          { label: "Без цвета", action: () => setColor(undefined, id) },
          ...COLORS.map((color) => ({ label: `Цвет: ${color.name}`, action: () => setColor(color.value, id) })),
          ...(node.parent === doc.root && doc.layout === "both" ? [
            { separator: true } as ContextMenuEntry,
            { label: "Ветка слева", action: () => apply((d) => updateNode(d, id, { side: "l" })) } as ContextMenuEntry,
            { label: "Ветка справа", action: () => apply((d) => updateNode(d, id, { side: "r" })) } as ContextMenuEntry,
          ] : []),
          { separator: true },
          { label: "Открыть свойства и заметку", action: () => openInspectorFor(id), shortcut: "Ctrl+I" },
        ],
      },
    ] : [
      { label: "Добавить главную ветвь", action: () => addChildAndEdit(doc.root), shortcut: "Tab" },
      ...(contextMenu.target.kind === "canvas" ? [
        { label: "Вставить как главные ветви", action: () => void pasteFromClipboard(doc.root), shortcut: "Ctrl+V" } satisfies ContextMenuEntry,
      ] : []),
    ];

    return [
      ...nodeItems,
      { label: "Поиск по карте", action: openSearch, shortcut: "Ctrl+F" },
      { label: "Навигация и вид", children: [
        { label: "Вписать карту в экран", action: () => canvasApi.current?.fit(), shortcut: "Ctrl+0" },
        { label: "Увеличить масштаб", action: () => canvasApi.current?.zoomBy(1.25), shortcut: "Ctrl++" },
        { label: "Уменьшить масштаб", action: () => canvasApi.current?.zoomBy(1 / 1.25), shortcut: "Ctrl+-" },
        { separator: true },
        { label: "Раскладка: две стороны", action: () => apply((d) => ({ ...d, layout: "both" as LayoutMode })) },
        { label: "Раскладка: только вправо", action: () => apply((d) => ({ ...d, layout: "right" as LayoutMode })) },
        { separator: true },
        { label: prefs.sidebar ? "Скрыть панель карт" : "Показать панель карт", action: toggleSidebar, shortcut: "Ctrl+B" },
        { label: prefs.inspector ? "Закрыть свойства" : "Открыть свойства выбранного узла", action: () => contextNode && !prefs.inspector ? openInspectorFor(id) : toggleInspector(), shortcut: "Ctrl+I" },
      ] },
      { label: "История изменений", children: [
        { label: "Отменить", action: undo, shortcut: "Ctrl+Z", disabled: !state.past.length },
        { label: "Повторить", action: redo, shortcut: "Ctrl+Shift+Z", disabled: !state.future.length },
        { label: "Сохранить сейчас", action: () => {
          const saved = persist(state);
          setSaveStatus(saved ? "saved" : "error");
          flash(saved ? "Сохранено" : "Не удалось сохранить");
        }, shortcut: "Ctrl+S" },
      ] },
      { label: "Импорт и экспорт", children: [
        { label: "Экспорт PNG", action: () => doExport("png", contextMap) },
        { label: "Экспорт SVG", action: () => doExport("svg", contextMap) },
        { label: "Экспорт Markdown", action: () => doExport("md", contextMap) },
        { label: "Экспорт JSON", action: () => doExport("json", contextMap) },
        { separator: true },
        { label: "Импортировать файл…", action: () => fileInput.current?.click() },
        { label: "Новая карта", action: newMap },
      ] },
      { label: "Внешний вид и справка", children: [
        { label: prefs.theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему", action: () => setPrefs((p) => ({ ...p, theme: p.theme === "dark" ? "light" : "dark" })) },
        { label: "Показать горячие клавиши", action: () => setHelp(true), shortcut: "?" },
      ] },
    ];
  })();

  const crumbs = pathTo(doc, selected)
    .map((id) => doc.nodes[id].text.split("\n")[0] || "…")
    .join("  /  ");

  return (
    <div
      className="flex h-full w-full select-none flex-col bg-bg text-fg"
      onMouseDown={(e) => {
        if (e.button === 0 && !editRef.current && (e.target as HTMLElement).closest("button")) e.preventDefault();
      }}
      onContextMenu={onRootContextMenu}
      onKeyDown={onRootKeyDown}
    >
      <TopBar
        name={doc.name}
        onRename={(name) => apply((d) => ({ ...d, name }), "rename")}
        canUndo={state.past.length > 0}
        canRedo={state.future.length > 0}
        onUndo={undo}
        onRedo={redo}
        layout={doc.layout}
        onLayout={(m: LayoutMode) => apply((d) => ({ ...d, layout: m }))}
        onSearch={openSearch}
        onFit={() => canvasApi.current?.fit()}
        theme={prefs.theme}
        onTheme={() => setPrefs((p) => ({ ...p, theme: p.theme === "dark" ? "light" : "dark" }))}
        sidebar={prefs.sidebar}
        onSidebar={toggleSidebar}
        inspector={prefs.inspector}
        onInspector={toggleInspector}
        onExport={doExport}
        onImport={() => fileInput.current?.click()}
        onHelp={() => setHelp(true)}
        onContextActions={(x, y, trigger) => openContextMenu({ kind: "node", id: selected }, x, y, trigger)}
      />

      <div className="relative flex min-h-0 flex-1">
        {(prefs.sidebar || prefs.inspector) && (
          <button
            type="button"
            aria-label="Закрыть боковую панель"
            className="absolute inset-0 z-10 bg-black/40 md:hidden"
            onClick={() => setPrefs((p) => ({ ...p, sidebar: false, inspector: false }))}
          />
        )}
        {prefs.sidebar && (
          <Sidebar
            docs={docsList}
            activeId={state.activeId}
            doc={doc}
            selected={selected}
            onOpen={(id) => dispatch({ type: "open", id })}
            onNew={newMap}
            onDuplicate={dupMap}
            onDelete={delMap}
            onImport={() => fileInput.current?.click()}
            onSelect={revealAndSelect}
            onToggle={toggleNode}
          />
        )}

        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <Canvas
              layout={layout}
              docId={doc.id}
              layoutMode={doc.layout}
              selected={selected}
              editing={edit?.id ?? null}
              draft={edit?.text ?? ""}
              matches={matchSet}
              currentMatch={matchSet ? (matchList[search.idx] ?? null) : null}
              apiRef={canvasApi}
              onSelect={setSelected}
              onEdit={startEdit}
              onDraft={(text) => editRef.current && setEditBoth({ ...editRef.current, text })}
              onCommit={commit}
              onCancel={cancelEdit}
              onToggle={toggleNode}
              onAddChild={(id) => addChildAndEdit(id)}
              onMove={moveTo}
            />

            {search.open && (
              <div
                role="search"
                aria-label="Поиск по карте"
                className="absolute left-1/2 top-3 flex h-8 w-80 -translate-x-1/2 items-center border border-fg bg-bg"
              >
                <input
                  autoFocus
                  aria-label="Поиск по узлам и заметкам"
                  value={search.q}
                  onChange={(e) => onSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      stepMatch(e.shiftKey ? -1 : 1);
                    } else if (e.key === "Escape") closeSearch();
                  }}
                  placeholder="Поиск по узлам и заметкам"
                  className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none"
                />
                <span className="px-2 font-mono text-[10px] text-muted">
                  {search.q.trim() ? `${matchList.length ? search.idx + 1 : 0}/${matchList.length}` : ""}
                </span>
                <button
                  type="button"
                  aria-label="Предыдущее совпадение"
                  onClick={() => stepMatch(-1)}
                  className="flex h-full w-7 items-center justify-center text-muted hover:bg-hover hover:text-fg"
                >
                  <ChevronUp size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Следующее совпадение"
                  onClick={() => stepMatch(1)}
                  className="flex h-full w-7 items-center justify-center text-muted hover:bg-hover hover:text-fg"
                >
                  <ChevronDown size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Закрыть поиск"
                  onClick={closeSearch}
                  className="flex h-full w-7 items-center justify-center border-l border-line text-muted hover:bg-hover hover:text-fg"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
          <MobileActionBar
            isRoot={!doc.nodes[selected].parent}
            hasChildren={doc.nodes[selected].children.length > 0}
            collapsed={!!doc.nodes[selected].collapsed}
            isEditing={edit?.id === selected}
            inspectorOpen={prefs.inspector}
            onAddChild={() => addChildAndEdit(selected)}
            onAddSibling={() => addSiblingAndEdit(selected, true)}
            onEdit={() => (edit?.id === selected ? commit("none") : startEdit(selected))}
            onToggle={() => toggleNode(selected)}
            onInspector={toggleInspector}
            onMore={(trigger) => {
              const rect = trigger.getBoundingClientRect();
              openContextMenu({ kind: "node", id: selected }, rect.left, rect.top - 8, trigger);
            }}
          />
        </main>

        {prefs.inspector && (
          <Inspector
            doc={doc}
            id={selected}
            onColor={setColor}
            onNote={(t) => apply((d) => updateNode(d, selected, { note: t || undefined }), `note:${selected}`)}
            onToggle={() => toggleNode(selected)}
            onAddChild={() => addChildAndEdit(selected)}
            onDelete={() => removeNode(selected)}
            onSide={(s) => apply((d) => updateNode(d, selected, { side: s }))}
            onClose={() => setPrefs((p) => ({ ...p, inspector: false }))}
          />
        )}
      </div>

      <footer className="flex h-6 shrink-0 items-center gap-4 border-t border-line bg-bg px-3 font-mono text-[10px] text-muted">
        <span className="shrink-0">
          {Object.keys(doc.nodes).length} узл. · глубина {maxDepth(doc)}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {notice ? <span className="text-fg">{notice}</span> : crumbs}
        </span>
        <span className="hidden shrink-0 lg:inline">
          Tab дочерний · Enter соседний · F2 правка · Space свернуть · ? справка
        </span>
        <span className={`shrink-0 ${saveStatus === "error" ? "text-red-600" : ""}`}>
          {saveStatus === "saved" ? "● сохранено" : saveStatus === "error" ? "! ошибка сохранения" : "○ сохранение…"}
        </span>
      </footer>

      {help && <HelpModal onClose={() => setHelp(false)} />}
      {contextMenu && (
        <ContextMenu
          key={contextMenu.key}
          x={contextMenu.x}
          y={contextMenu.y}
          label={contextNode?.text.split("\n")[0] || (contextMenu.target.kind === "map" ? contextMap.name : "Действия карты")}
          items={contextItems}
          onClose={closeContextMenu}
        />
      )}

      <input
        ref={fileInput}
        type="file"
        accept=".json,.md,.markdown,.txt,text/plain,application/json"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
