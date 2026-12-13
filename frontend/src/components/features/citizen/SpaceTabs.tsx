"use client";

import { useRef, type ReactNode } from "react";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

interface SpaceTabsProps {
  tabs: TabItem[];
  active: string;
  onChange: (id: string) => void;
  children: ReactNode; // contenido del panel activo
}

/** Pestañas accesibles (role=tablist, flechas izquierda/derecha). */
export function SpaceTabs({ tabs, active, onChange, children }: SpaceTabsProps) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const index = tabs.findIndex((t) => t.id === active);
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    onChange(next.id);
    refs.current[next.id]?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-label="Mi espacio" className="grid grid-cols-2 border-b border-border" onKeyDown={onKeyDown}>
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                refs.current[tab.id] = el;
              }}
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={`min-h-touch border-b-[3px] font-semibold ${
                selected ? "border-primary text-primary" : "border-transparent text-muted"
              }`}
            >
              {tab.label}
              {tab.count !== undefined && <span className="tabular ml-1 text-sm">({tab.count})</span>}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`} className="pt-4">
        {children}
      </div>
    </div>
  );
}
