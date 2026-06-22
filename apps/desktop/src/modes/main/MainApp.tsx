import { Home, Lightbulb } from "lucide-react";
import { useState } from "react";

import { MainPlaceholder } from "./MainPlaceholder";
import { VisionsTab } from "./VisionsTab";

type MainTab = "home" | "visions";

const TABS: { id: MainTab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "visions", label: "Visions", icon: Lightbulb }
];

/**
 * The "Main" app mode. A top tab bar switches between Home (the landing surface)
 * and Visions (obsidian vision pages → builder-agent chats). Tab 2 = Visions per
 * the vision note.
 */
export function MainApp() {
  const [tab, setTab] = useState<MainTab>("home");

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-line px-4 pt-3">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors ${
              tab === id
                ? "border-accent text-accent"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
            onClick={() => setTab(id)}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {tab === "home" ? <MainPlaceholder /> : <VisionsTab />}
      </div>
    </div>
  );
}
