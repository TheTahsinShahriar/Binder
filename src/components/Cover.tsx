import { useState, type CSSProperties } from "react";
import { coverTone } from "../lib/tone";

const trims = new Map<string, Promise<string | undefined>>();

/** A Scribd thumbnail with any white border cut off, worked out as it comes into view. */
export function Cover({ src }: { src: string }) {
  const [trim, setTrim] = useState<string>();
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      style={{ objectViewBox: trim } as CSSProperties}
      onLoad={() => {
        let found = trims.get(src);
        if (!found) trims.set(src, (found = coverTone(src).then((tone) => tone?.trim)));
        void found.then(setTrim);
      }}
    />
  );
}
