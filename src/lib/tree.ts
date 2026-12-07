import type { LayoutMode, MapDoc, MNode, Side, TreeData } from "../types";

let counter = 0;
export const uid = () =>
  Date.now().toString(36).slice(-4) +
  (counter++).toString(36) +
  Math.random().toString(36).slice(2, 6);

export function createDoc(
  name = "Новая карта",
  rootText = "Центральная идея",
  layout: LayoutMode = "both",
): MapDoc {
  const id = uid();
  const root = uid();
  return {
    id,
    name,
    root,
    layout,
    updated: Date.now(),
    nodes: { [root]: { id: root, text: rootText, parent: null, children: [] } },
  };
}

const touch = (doc: MapDoc, nodes: Record<string, MNode>): MapDoc => ({
  ...doc,
  nodes,
  updated: Date.now(),
});

export function countNodes(doc: MapDoc) {
  return Object.keys(doc.nodes).length;
}

export function depthOf(doc: MapDoc, id: string) {
  let d = 0;
  let cur = doc.nodes[id];
  while (cur && cur.parent) {
    d++;
    cur = doc.nodes[cur.parent];
  }
  return d;
}

export function maxDepth(doc: MapDoc) {
  let max = 0;
  const walk = (id: string, d: number) => {
    max = Math.max(max, d);
    doc.nodes[id].children.forEach((c) => walk(c, d + 1));
  };
  walk(doc.root, 0);
  return max;
}

export function pathTo(doc: MapDoc, id: string): string[] {
  const out: string[] = [];
  let cur: MNode | undefined = doc.nodes[id];
  while (cur) {
    out.unshift(cur.id);
    cur = cur.parent ? doc.nodes[cur.parent] : undefined;
  }
  return out;
}

export function subtreeIds(doc: MapDoc, id: string): string[] {
  const out: string[] = [];
  const walk = (i: string) => {
    out.push(i);
    doc.nodes[i].children.forEach(walk);
  };
  walk(id);
  return out;
}

/** true, если id совпадает с ancestor или лежит внутри его поддерева */
export function isInside(doc: MapDoc, id: string, ancestor: string) {
  let cur: MNode | undefined = doc.nodes[id];
  while (cur) {
    if (cur.id === ancestor) return true;
    cur = cur.parent ? doc.nodes[cur.parent] : undefined;
  }
  return false;
}

/** Выбирает сторону корня с меньшим весом (в узлах) */
export function autoSide(doc: MapDoc, parentId: string): Side {
  const weight = { l: 0, r: 0 };
  doc.nodes[parentId].children.forEach((c) => {
    weight[doc.nodes[c].side === "l" ? "l" : "r"] += subtreeIds(doc, c).length;
  });
  return weight.r <= weight.l ? "r" : "l";
}

export function addChild(
  doc: MapDoc,
  parentId: string,
  opts: { text?: string; index?: number; side?: Side; id?: string } = {},
): [MapDoc, string] {
  const p = doc.nodes[parentId];
  const id = opts.id ?? uid();
  const node: MNode = { id, text: opts.text ?? "", parent: parentId, children: [] };
  if (parentId === doc.root) node.side = opts.side ?? autoSide(doc, parentId);
  const children = [...p.children];
  children.splice(opts.index ?? children.length, 0, id);
  return [
    touch(doc, {
      ...doc.nodes,
      [id]: node,
      [parentId]: { ...p, children, collapsed: false },
    }),
    id,
  ];
}

export function addSibling(
  doc: MapDoc,
  id: string,
  after: boolean,
  newId?: string,
): [MapDoc, string] {
  const n = doc.nodes[id];
  if (!n.parent) return addChild(doc, id, { id: newId });
  const idx = doc.nodes[n.parent].children.indexOf(id) + (after ? 1 : 0);
  return addChild(doc, n.parent, { index: idx, side: n.side, id: newId });
}

export function updateNode(doc: MapDoc, id: string, patch: Partial<MNode>): MapDoc {
  const n = doc.nodes[id];
  if (!n) return doc;
  return touch(doc, { ...doc.nodes, [id]: { ...n, ...patch } });
}

export function deleteNode(doc: MapDoc, id: string): [MapDoc, string] {
  const n = doc.nodes[id];
  if (!n || !n.parent) return [doc, id];
  const p = doc.nodes[n.parent];
  const idx = p.children.indexOf(id);
  const next = p.children[idx + 1] ?? p.children[idx - 1] ?? p.id;
  const nodes = { ...doc.nodes };
  subtreeIds(doc, id).forEach((i) => delete nodes[i]);
  nodes[p.id] = { ...p, children: p.children.filter((c) => c !== id) };
  return [touch(doc, nodes), next];
}

/**
 * Перемещает узел. index — позиция в списке детей нового родителя
 * (до удаления узла из старого места).
 */
export function moveNode(
  doc: MapDoc,
  id: string,
  newParentId: string,
  index?: number,
  side?: Side,
): MapDoc {
  const n = doc.nodes[id];
  if (!n || !n.parent) return doc;
  if (isInside(doc, newParentId, id)) return doc;
  const nodes = { ...doc.nodes };
  const oldP = nodes[n.parent];
  const oldIdx = oldP.children.indexOf(id);
  nodes[oldP.id] = { ...oldP, children: oldP.children.filter((c) => c !== id) };
  const newP = nodes[newParentId];
  const children = [...newP.children];
  let at = index ?? children.length;
  if (oldP.id === newParentId && oldIdx < at) at -= 1;
  at = Math.max(0, Math.min(children.length, at));
  children.splice(at, 0, id);
  nodes[newParentId] = { ...newP, children, collapsed: false };
  const moved: MNode = { ...n, parent: newParentId };
  if (newParentId === doc.root) {
    moved.side = side ?? n.side ?? autoSide(doc, newParentId);
  } else {
    delete moved.side;
  }
  nodes[id] = moved;
  return touch(doc, nodes);
}

export function toTree(doc: MapDoc, id: string): TreeData {
  const n = doc.nodes[id];
  return {
    text: n.text,
    color: n.color,
    note: n.note,
    collapsed: n.collapsed,
    side: n.side,
    children: n.children.map((c) => toTree(doc, c)),
  };
}

export function insertTree(
  doc: MapDoc,
  parentId: string,
  tree: TreeData,
  index?: number,
  side?: Side,
): [MapDoc, string] {
  const nodes = { ...doc.nodes };
  const build = (t: TreeData, parent: string): string => {
    const id = uid();
    const node: MNode = { id, text: t.text, parent, children: [] };
    if (t.color) node.color = t.color;
    if (t.note) node.note = t.note;
    if (t.collapsed) node.collapsed = true;
    nodes[id] = node;
    node.children = t.children.map((c) => build(c, id));
    return id;
  };
  const newId = build(tree, parentId);
  const p = nodes[parentId];
  const children = [...p.children];
  children.splice(index ?? children.length, 0, newId);
  nodes[parentId] = { ...p, children, collapsed: false };
  if (parentId === doc.root) {
    nodes[newId] = { ...nodes[newId], side: side ?? tree.side ?? autoSide(doc, parentId) };
  }
  return [touch(doc, nodes), newId];
}

export function duplicateNode(doc: MapDoc, id: string): [MapDoc, string] {
  const n = doc.nodes[id];
  if (!n.parent) return [doc, id];
  const idx = doc.nodes[n.parent].children.indexOf(id) + 1;
  return insertTree(doc, n.parent, toTree(doc, id), idx, n.side);
}

/** Создаёт документ из дерева, равномерно распределяя ветки по сторонам */
export function fromTree(tree: TreeData, name: string, layout: LayoutMode = "both"): MapDoc {
  const doc = createDoc(name, tree.text, layout);
  let d = updateNode(doc, doc.root, { color: tree.color, note: tree.note });
  tree.children.forEach((c) => {
    d = insertTree(d, d.root, c)[0];
  });
  return d;
}

/** Раскрывает всех предков узла. Возвращает тот же doc, если ничего не свёрнуто */
export function revealNode(doc: MapDoc, id: string): MapDoc {
  let nodes: Record<string, MNode> | null = null;
  let cur = doc.nodes[id]?.parent;
  while (cur) {
    const n = (nodes ?? doc.nodes)[cur];
    if (n.collapsed) {
      nodes = nodes ?? { ...doc.nodes };
      nodes[cur] = { ...n, collapsed: false };
    }
    cur = n.parent;
  }
  return nodes ? { ...doc, nodes } : doc;
}

export function allIdsDFS(doc: MapDoc): string[] {
  return subtreeIds(doc, doc.root);
}
