import { SYMBOLS } from "./symbols";

export type IconName = keyof typeof SYMBOLS;

// Material Symbols Rounded as a variable font: outlined at rest, filled when its control is
// the active one (see index.css), with the optical size following the drawn size.
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <span className={`icon icon-${name}`} aria-hidden="true" style={{ fontSize: size }}>
      {SYMBOLS[name]}
    </span>
  );
}
