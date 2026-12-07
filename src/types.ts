export type Side = "l" | "r";
export type LayoutMode = "both" | "right";

export interface MNode {
  id: string;
  text: string;
  parent: string | null;
  children: string[];
  collapsed?: boolean;
  color?: string;
  note?: string;
  side?: Side;
}

export interface MapDoc {
  id: string;
  name: string;
  root: string;
  nodes: Record<string, MNode>;
  layout: LayoutMode;
  updated: number;
}

export interface TreeData {
  text: string;
  color?: string;
  note?: string;
  collapsed?: boolean;
  side?: Side;
  children: TreeData[];
}

export const COLORS: { key: string; value: string; name: string }[] = [
  { key: "1", value: "#dc2626", name: "Красный" },
  { key: "2", value: "#d97706", name: "Оранжевый" },
  { key: "3", value: "#16a34a", name: "Зелёный" },
  { key: "4", value: "#0d9488", name: "Бирюзовый" },
  { key: "5", value: "#2563eb", name: "Синий" },
  { key: "6", value: "#7c3aed", name: "Фиолетовый" },
  { key: "7", value: "#db2777", name: "Розовый" },
];
