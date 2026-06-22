import { useState } from "react";

import { BottomNav } from "./shell/BottomNav";
import { ALL_MODES, DEFAULT_MODE_ID, NAV_ITEMS } from "./shell/registry";

/**
 * Top-level shell. The bottom bar switches between full-screen "app modes"
 * (see shell/registry). Each mode owns the entire content area above the bar.
 */
export function App() {
  const [activeModeId, setActiveModeId] = useState<string>(DEFAULT_MODE_ID);
  const activeMode = ALL_MODES.find((mode) => mode.id === activeModeId) ?? ALL_MODES[0];

  return (
    <div className="mode-shell">
      <div className="mode-content">{activeMode.render()}</div>
      <BottomNav items={NAV_ITEMS} activeModeId={activeModeId} onSelect={setActiveModeId} />
    </div>
  );
}
