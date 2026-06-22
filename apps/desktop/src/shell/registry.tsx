import { FlaskConical, Home } from "lucide-react";
import type { ReactNode } from "react";

import { DesiredFeaturesApp } from "../modes/desired-features/DesiredFeaturesApp";
import { MainPlaceholder } from "../modes/main/MainPlaceholder";
import { MainlineOldApp } from "../modes/mainline-old/MainlineOldApp";

/**
 * An "app mode" is a full-screen layout the bottom bar can switch to.
 * The bottom bar is the top-level switcher between these — each one owns the
 * entire content area (its own sidebar/tabs/panels live inside `render`).
 *
 * To add a new app: define an `AppMode`, add it to `ALL_MODES`, and reference
 * it from a `NAV_ITEMS` entry (either a direct bottom-bar button or inside a
 * dropdown section). No other wiring needed.
 */
export type AppMode = {
  id: string;
  label: string;
  render: () => ReactNode;
};

/** A bottom-bar entry: either a single mode button, or a dropdown of modes. */
export type NavItem =
  | { kind: "mode"; id: string; label: string; icon: ReactNode; mode: AppMode }
  | {
      kind: "menu";
      id: string;
      label: string;
      icon: ReactNode;
      sections: { title: string; modes: AppMode[] }[];
    };

export const MAIN_MODE: AppMode = {
  id: "main",
  label: "Main",
  render: () => <MainPlaceholder />
};

export const MAINLINE_OLD_MODE: AppMode = {
  id: "mainline-old",
  label: "Mainline Old",
  render: () => <MainlineOldApp />
};

export const DESIRED_FEATURES_MODE: AppMode = {
  id: "desired-features",
  label: "Desired Features",
  render: () => <DesiredFeaturesApp />
};

export const NAV_ITEMS: NavItem[] = [
  { kind: "mode", id: "main", label: "Main", icon: <Home size={18} />, mode: MAIN_MODE },
  {
    kind: "menu",
    id: "experimental",
    label: "Experimental",
    icon: <FlaskConical size={18} />,
    sections: [
      { title: "Tools", modes: [DESIRED_FEATURES_MODE] },
      { title: "Legacy", modes: [MAINLINE_OLD_MODE] }
    ]
  }
];

export const ALL_MODES: AppMode[] = [MAIN_MODE, DESIRED_FEATURES_MODE, MAINLINE_OLD_MODE];

export const DEFAULT_MODE_ID = MAIN_MODE.id;
