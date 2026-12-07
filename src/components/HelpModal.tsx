import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Kbd } from "./ui";

const GROUPS: { title: string; rows: [string[], string][] }[] = [
  {
    title: "Структура",
    rows: [
      [["Tab"], "Дочерний узел"],
      [["Enter"], "Соседний узел ниже"],
      [["Shift", "Enter"], "Соседний узел выше"],
      [["F2"], "Редактировать (или двойной клик)"],
      [["Del"], "Удалить ветку"],
      [["Ctrl", "D"], "Дублировать ветку"],
      [["Space"], "Свернуть / развернуть"],
      [["Alt", "↑↓"], "Переместить среди соседей"],
      [["Alt", "→"], "Вложить в предыдущего соседа"],
      [["Alt", "←"], "Вынести на уровень выше"],
      [["0–7"], "Цвет ветки (0 — сброс)"],
    ],
  },
  {
    title: "Навигация",
    rows: [
      [["↑", "↓", "←", "→"], "Переход между узлами"],
      [["Home"], "К центральному узлу"],
      [["Shift", "F10"], "Контекстные действия выбранного объекта"],
      [["ПКМ"], "Контекстное меню узла, карты или холста"],
      [["Ctrl", "F"], "Поиск по карте"],
      [["Ctrl", "0"], "Вписать в экран"],
      [["Ctrl", "+/−"], "Масштаб"],
      [["Колесо"], "Масштаб (тачпад — панорама)"],
      [["Фон"], "Перетаскивание — панорама"],
    ],
  },
  {
    title: "Правка и файлы",
    rows: [
      [["Ctrl", "Z"], "Отменить"],
      [["Ctrl", "Shift", "Z"], "Повторить"],
      [["Ctrl", "C/X/V"], "Копировать / вырезать / вставить ветку"],
      [["Ctrl", "V"], "Вставка текста-списка создаёт узлы"],
      [["Ctrl", "B"], "Панель карт"],
      [["Ctrl", "I"], "Свойства узла"],
    ],
  },
  {
    title: "В режиме редактирования",
    rows: [
      [["Enter"], "Подтвердить"],
      [["Shift", "Enter"], "Новая строка"],
      [["Tab"], "Подтвердить и создать дочерний"],
      [["Esc"], "Отменить"],
    ],
  },
  {
    title: "Мышь и сенсорный экран",
    rows: [
      [["Перетащить"], "Узел на узел — сменить родителя"],
      [["Перетащить"], "На верх/низ узла — вставить рядом"],
      [["Перетащить"], "На левую/правую половину центра — выбрать сторону"],
      [["1 палец"], "Перетащить фон — панорамировать карту"],
      [["1 палец"], "Перетащить узел — переместить ветку"],
      [["2 пальца"], "Щипок — масштабировать, сдвиг — панорамировать"],
      [["Панель снизу"], "Быстрые действия выбранного узла на телефоне"],
    ],
  },
];

export default function HelpModal({ onClose }: { onClose(): void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    focusable()[0]?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "?") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        e.preventDefault();
        return;
      }
      if (!dialog?.contains(document.activeElement)) {
        e.preventDefault();
        items[0].focus();
        return;
      }
      if (e.shiftKey && document.activeElement === items[0]) {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === items[items.length - 1]) {
        e.preventDefault();
        items[0].focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-dialog-title"
        className="flex max-h-full w-full max-w-3xl flex-col border border-fg bg-bg"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-line pl-4 pr-1">
          <h2 id="help-dialog-title" className="font-mono text-[11px] uppercase tracking-[0.18em]">
            Горячие клавиши
          </h2>
          <button
            type="button"
            aria-label="Закрыть справку"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center text-muted hover:bg-hover hover:text-fg"
          >
            <X size={15} />
          </button>
        </div>
        <div className="grid flex-1 grid-cols-1 gap-x-8 gap-y-5 overflow-y-auto p-4 md:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="mb-2 border-b border-line pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                {g.title}
              </h3>
              <ul className="space-y-1.5">
                {g.rows.map(([keys, label], i) => (
                  <li key={i} className="flex items-center justify-between gap-3">
                    <span>{label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
