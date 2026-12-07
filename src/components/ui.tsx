import type { ReactNode } from "react";
import { cn } from "../utils/cn";

export function IconBtn({
  title,
  onClick,
  active,
  disabled,
  children,
  className,
}: {
  title: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center text-muted transition-colors hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-30 sm:h-7 sm:w-7",
        active && "bg-hover text-fg",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-block min-w-5 border border-line bg-panel px-1 text-center font-mono text-[10px] leading-4 text-muted">
      {children}
    </kbd>
  );
}

export function VDivider() {
  return <span className="mx-1 h-4 w-px shrink-0 bg-line" />;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="px-3 pb-1.5 pt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
      {children}
    </div>
  );
}
