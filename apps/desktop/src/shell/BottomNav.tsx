import { ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { NavItem } from "./registry";

export function BottomNav({
  items,
  activeModeId,
  onSelect
}: {
  items: NavItem[];
  activeModeId: string;
  onSelect: (modeId: string) => void;
}) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointer = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) setOpenMenuId(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenuId]);

  const pick = (modeId: string) => {
    onSelect(modeId);
    setOpenMenuId(null);
  };

  return (
    <nav className="bottom-nav" ref={navRef}>
      {items.map((item) => {
        if (item.kind === "mode") {
          return (
            <button
              key={item.id}
              className={`bottom-nav-item ${activeModeId === item.mode.id ? "active" : ""}`}
              onClick={() => pick(item.mode.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        }

        const containsActive = item.sections.some((section) =>
          section.modes.some((mode) => mode.id === activeModeId)
        );
        const open = openMenuId === item.id;

        return (
          <div className="bottom-nav-menu" key={item.id}>
            {open && (
              <div className="bottom-nav-dropdown" role="menu">
                {item.sections.map((section) => (
                  <div className="bottom-nav-section" key={section.title}>
                    <div className="bottom-nav-section-title">{section.title}</div>
                    {section.modes.map((mode) => (
                      <button
                        key={mode.id}
                        role="menuitem"
                        className={`bottom-nav-dropdown-item ${activeModeId === mode.id ? "active" : ""}`}
                        onClick={() => pick(mode.id)}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
            <button
              className={`bottom-nav-item ${containsActive ? "active" : ""} ${open ? "open" : ""}`}
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={() => setOpenMenuId(open ? null : item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              <ChevronUp size={14} className={`bottom-nav-caret ${open ? "open" : ""}`} />
            </button>
          </div>
        );
      })}
    </nav>
  );
}
