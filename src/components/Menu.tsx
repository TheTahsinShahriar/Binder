import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./Icon";

export interface MenuItem {
  /** Left out to keep the space but show nothing, as for unticked choices. */
  icon?: IconName;
  label: string;
  run: () => void;
}

export interface Point {
  x: number;
  y: number;
}

/** Opens at the pointer on a desktop, and as a sheet from the bottom on a phone. */
export function Menu({ at, title, items, onClose }: { at: Point; title: string; items: MenuItem[]; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    addEventListener("scroll", onClose, { passive: true });
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("scroll", onClose);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="scrim"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        role="menu"
        className="menu"
        style={{
          left: Math.max(8, Math.min(at.x, innerWidth - 248)),
          top: Math.max(8, Math.min(at.y, innerHeight - items.length * 40 - 24)),
        }}
      >
        <header>
          <strong>{title}</strong>
          <button aria-label="Close">
            <Icon name="close" size={24} />
          </button>
        </header>
        {items.map((item) => (
          <button key={item.label} role="menuitem" onClick={item.run}>
            {item.icon ? <Icon name={item.icon} size={20} /> : <span className="icon" style={{ width: 20 }} />}
            {item.label}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
