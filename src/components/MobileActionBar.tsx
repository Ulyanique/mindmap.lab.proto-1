import {
  ChevronsDownUp,
  ChevronsUpDown,
  Ellipsis,
  Pencil,
  Plus,
  CornerDownRight,
  SlidersHorizontal,
} from "lucide-react";

interface Props {
  isRoot: boolean;
  hasChildren: boolean;
  collapsed: boolean;
  isEditing: boolean;
  inspectorOpen: boolean;
  onAddChild(): void;
  onAddSibling(): void;
  onEdit(): void;
  onToggle(): void;
  onInspector(): void;
  onMore(trigger: HTMLButtonElement): void;
}

export default function MobileActionBar({
  isRoot,
  hasChildren,
  collapsed,
  isEditing,
  inspectorOpen,
  onAddChild,
  onAddSibling,
  onEdit,
  onToggle,
  onInspector,
  onMore,
}: Props) {
  const buttonClass =
    "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-muted hover:bg-hover hover:text-fg active:bg-hover disabled:opacity-40";

  return (
    <nav
      aria-label="Быстрые действия с узлом"
      className="flex h-16 shrink-0 items-stretch border-t border-line bg-bg px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <button type="button" aria-label="Добавить дочерний узел" title="Добавить дочерний узел" className={buttonClass} onClick={onAddChild}>
        <Plus size={18} />
        <span className="max-w-full truncate text-[10px] leading-3">Дочерний</span>
      </button>
      {!isRoot && (
        <button type="button" aria-label="Добавить соседний узел" title="Добавить соседний узел" className={buttonClass} onClick={onAddSibling}>
          <CornerDownRight size={17} />
          <span className="max-w-full truncate text-[10px] leading-3">Соседний</span>
        </button>
      )}
      <button type="button" aria-label={isEditing ? "Завершить редактирование" : "Редактировать узел"} title={isEditing ? "Завершить редактирование" : "Редактировать узел"} className={buttonClass} onClick={onEdit}>
        <Pencil size={16} />
        <span className="max-w-full truncate text-[10px] leading-3">Правка</span>
      </button>
      {hasChildren && (
        <button type="button" aria-label={collapsed ? "Развернуть ветку" : "Свернуть ветку"} title={collapsed ? "Развернуть ветку" : "Свернуть ветку"} className={buttonClass} onClick={onToggle}>
          {collapsed ? <ChevronsUpDown size={17} /> : <ChevronsDownUp size={17} />}
          <span className="max-w-full truncate text-[10px] leading-3">{collapsed ? "Развернуть" : "Свернуть"}</span>
        </button>
      )}
      <button type="button" aria-label={inspectorOpen ? "Закрыть свойства узла" : "Открыть свойства узла"} title="Свойства узла" className={`${buttonClass} ${inspectorOpen ? "bg-hover text-fg" : ""}`} onClick={onInspector}>
        <SlidersHorizontal size={17} />
        <span className="max-w-full truncate text-[10px] leading-3">Свойства</span>
      </button>
      <button type="button" aria-label="Другие действия с узлом" title="Другие действия" className={buttonClass} onClick={(event) => onMore(event.currentTarget)}>
        <Ellipsis size={19} />
        <span className="max-w-full truncate text-[10px] leading-3">Ещё</span>
      </button>
    </nav>
  );
}
