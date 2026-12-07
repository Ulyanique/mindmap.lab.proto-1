import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import Canvas, { type CanvasApi } from "./components/Canvas";
import TopBar, { type ExportKind } from "./components/TopBar";
import Sidebar from "./components/Sidebar";
import Inspector from "./components/Inspector";
import HelpModal from "./components/HelpModal";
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

  const reorder = (dir: -1 | 1) => {
    const n = doc.nodes[selected];
    if (!n.parent) return;
    const sib = sameSideSiblings(selected);
    const nb = sib[sib.indexOf(selected) + dir];
    if (!nb) return;
    const ti = doc.nodes[n.parent].children.indexOf(nb);
    apply((d) => moveNode(d, selected, n.parent!, dir < 0 ? ti : ti + 1));
  };

  const indent = () => {
    const n = doc.nodes[selected];
    if (!n.parent) return;
    const sib = sameSideSiblings(selected);
    const prev = sib[sib.indexOf(selected) - 1];
    if (prev) apply((d) => moveNode(d, selected, prev));
  };

  const outdent = () => {
    const n = doc.nodes[selected];
    if (!n.parent) return;
    const p = doc.nodes[n.parent];
    if (!p.parent) return;
    const g = doc.nodes[p.parent];
    apply((d) => moveNode(d, selected, g.id, g.children.indexOf(p.id) + 1, p.side));
  };

  const setColor = (color: string | undefined) => apply((d) => updateNode(d, selected, { color }));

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
  const doCopy = (cut: boolean) => {
    const tree = toTree(doc, selected);
    const text = treeToOutline(tree);
    clip.current = { text, tree };
    navigator.clipboard?.writeText(text).catch(() => undefined);
    flash(cut ? "Вырезано" : "Скопировано");
    if (cut && selected !== doc.root) removeNode(selected);
  };

  const doPaste = (text: string) => {
    const forest =
      clip.current && clip.current.text === text ? [clip.current.tree] : parseOutline(text);
    if (!forest.length) return;
    let cur = doc;
    const ids: string[] = [];
    forest.forEach((t) => {
      const [nd, id] = insertTree(cur, selected, t);
      cur = nd;
      ids.push(id);
    });
    apply(() => cur);
    setSelected(ids[0]);
    flash(`Вставлено узлов: ${forest.length}`);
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
  const doExport = async (kind: ExportKind) => {
    const name = safeName(doc.name);
    try {
      if (kind === "json") download(docToJSON(doc), `${name}.mindmap.json`, "application/json");
      else if (kind === "md") download(docToMarkdown(doc), `${name}.md`, "text/markdown");
      else {
        const { svg, width, height } = layoutToSVG(computeLayout(doc), prefs.theme);
        if (kind === "svg") download(svg, `${name}.svg`, "image/svg+xml");
        else {
          const blob = await svgToPngBlob(svg, width, height, THEMES[prefs.theme].bg);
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

  const crumbs = pathTo(doc, selected)
    .map((id) => doc.nodes[id].text.split("\n")[0] || "…")
    .join("  /  ");

  return (
    <div
      className="flex h-full w-full select-none flex-col bg-bg text-fg"
      onMouseDown={(e) => {
        if (!editRef.current && (e.target as HTMLElement).closest("button")) e.preventDefault();
      }}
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

        <main className="relative min-w-0 flex-1">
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
