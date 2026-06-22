import { Compass } from "lucide-react";

export function MainPlaceholder() {
  return (
    <section className="main-placeholder">
      <div className="main-placeholder-card">
        <Compass size={28} />
        <div className="eyebrow">Main</div>
        <h1>Main workspace</h1>
        <p>
          This is the new home surface. It is intentionally empty for now — use the bar below to switch
          apps. <strong>Experimental → Mainline Old</strong> opens the existing command center.
        </p>
      </div>
    </section>
  );
}
