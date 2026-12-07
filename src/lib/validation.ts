import type { MapDoc, MNode, Side, TreeData } from "../types";
import { COLORS } from "../types";

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_NODES = 20_000;
const MAX_DEPTH = 256;
const MAX_TEXT_LENGTH = 100_000;
const RESERVED_IDS = new Set(["__proto__", "prototype", "constructor"]);
const COLOR_VALUES = new Set(COLORS.map((color) => color.value));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function requireText(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length > MAX_TEXT_LENGTH) {
    throw new Error(`${label}: ожидалась строка не длиннее ${MAX_TEXT_LENGTH} символов`);
  }
  return value;
}

function optionalColor(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !COLOR_VALUES.has(value)) {
    throw new Error("Недопустимое значение цвета");
  }
  return value;
}

function optionalSide(value: unknown): Side | undefined {
  if (value === undefined) return undefined;
  if (value !== "l" && value !== "r") throw new Error("Недопустимая сторона узла");
  return value;
}

/** Проверяет и нормализует дерево из JSON до передачи его рекурсивным операциям. */
export function validateTreeData(value: unknown): TreeData {
  let count = 0;
  const visit = (candidate: unknown, depth: number): TreeData => {
    if (!isRecord(candidate)) throw new Error("Некорректный узел дерева");
    if (depth > MAX_DEPTH) throw new Error(`Глубина дерева превышает ${MAX_DEPTH}`);
    if (++count > MAX_NODES) throw new Error(`В дереве больше ${MAX_NODES} узлов`);
    if (!Array.isArray(candidate.children)) throw new Error("У узла отсутствует список children");
    if (candidate.collapsed !== undefined && typeof candidate.collapsed !== "boolean") {
      throw new Error("Некорректное значение collapsed");
    }
    const note = candidate.note === undefined ? undefined : requireText(candidate.note, "note");
    const color = optionalColor(candidate.color);
    const side = optionalSide(candidate.side);
    return {
      text: requireText(candidate.text, "text"),
      ...(color ? { color } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(candidate.collapsed === true ? { collapsed: true } : {}),
      ...(side ? { side } : {}),
      children: candidate.children.map((child) => visit(child, depth + 1)),
    };
  };
  return visit(value, 0);
}

/** Проверяет целостность связного дерева и отбрасывает неизвестные поля документа. */
export function validateMapDoc(value: unknown): MapDoc {
  if (!isRecord(value) || !isRecord(value.nodes)) throw new Error("Некорректный формат карты");
  const id = requireText(value.id, "id");
  const root = requireText(value.root, "root");
  const name = requireText(value.name, "name");
  if (!id || id.length > 128 || RESERVED_IDS.has(id) || !root || RESERVED_IDS.has(root)) {
    throw new Error("Некорректные идентификаторы карты");
  }
  if (value.layout !== "both" && value.layout !== "right") throw new Error("Некорректный режим раскладки");
  if (typeof value.updated !== "number" || !Number.isFinite(value.updated)) {
    throw new Error("Некорректная дата обновления карты");
  }

  const rawNodes = value.nodes;
  const ids = Object.keys(rawNodes);
  if (!ids.length || ids.length > MAX_NODES) throw new Error(`Число узлов должно быть от 1 до ${MAX_NODES}`);
  const nodes: Record<string, MNode> = Object.create(null) as Record<string, MNode>;

  for (const nodeId of ids) {
    const candidate = rawNodes[nodeId];
    if (RESERVED_IDS.has(nodeId) || nodeId.length > 128 || !isRecord(candidate)) {
      throw new Error("Некорректный идентификатор или содержимое узла");
    }
    if (candidate.id !== nodeId) throw new Error(`Идентификатор узла ${nodeId} не совпадает с ключом`);
    if (candidate.parent !== null && typeof candidate.parent !== "string") {
      throw new Error(`Некорректный parent у узла ${nodeId}`);
    }
    if (!Array.isArray(candidate.children) || !candidate.children.every((child) => typeof child === "string")) {
      throw new Error(`Некорректный список children у узла ${nodeId}`);
    }
    if (candidate.collapsed !== undefined && typeof candidate.collapsed !== "boolean") {
      throw new Error(`Некорректное collapsed у узла ${nodeId}`);
    }
    const note = candidate.note === undefined ? undefined : requireText(candidate.note, "note");
    const color = optionalColor(candidate.color);
    const side = optionalSide(candidate.side);
    nodes[nodeId] = {
      id: nodeId,
      text: requireText(candidate.text, "text"),
      parent: candidate.parent,
      children: [...candidate.children] as string[],
      ...(candidate.collapsed === true ? { collapsed: true } : {}),
      ...(color ? { color } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(side ? { side } : {}),
    };
  }

  const rootNode = nodes[root];
  if (!rootNode || rootNode.parent !== null) throw new Error("Корневой узел карты некорректен");
  const visited = new Set<string>();
  const stack: Array<{ id: string; depth: number }> = [{ id: root, depth: 0 }];
  while (stack.length) {
    const { id: currentId, depth } = stack.pop()!;
    if (depth > MAX_DEPTH) throw new Error(`Глубина карты превышает ${MAX_DEPTH}`);
    if (visited.has(currentId)) throw new Error("В карте обнаружен цикл или повторная ссылка");
    visited.add(currentId);
    const current = nodes[currentId];
    if (!current) throw new Error(`Не найден узел ${currentId}`);
    const childSet = new Set<string>();
    for (const childId of current.children) {
      if (childSet.has(childId)) throw new Error(`Повторный дочерний узел у ${currentId}`);
      childSet.add(childId);
      const child = nodes[childId];
      if (!child || child.parent !== currentId) throw new Error(`Нарушена связь родителя и потомка у ${childId}`);
      stack.push({ id: childId, depth: depth + 1 });
    }
  }
  if (visited.size !== ids.length) throw new Error("В карте есть недостижимые узлы");

  return {
    id,
    name,
    root,
    nodes,
    layout: value.layout,
    updated: value.updated,
  };
}
