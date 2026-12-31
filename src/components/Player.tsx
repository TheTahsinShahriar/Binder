import { useEffect, useRef, useState, type TouchEvent } from "react";
import type { Job } from "../lib/queue";
import { NowPlaying, QueueLists, splitQueue } from "./Queue";
import { Glow } from "./Glow";
import { Icon } from "./Icon";

/**
 * The miniplayer, opened up to the whole screen. A wide window shows the queue beside the
 * current document; a phone keeps it in a sheet at the bottom that you swipe up.
 */
export function Player({ jobs, onClose, onError }: {
  jobs: Job[];
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const [queue, setQueue] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; atTop: boolean } | null>(null);
  const { current, next } = splitQueue(jobs);

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".menu")) onClose();
    };
    addEventListener("keydown", escape);
    // The page behind stays where it was.
    document.documentElement.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", escape);
      document.documentElement.style.overflow = "";
    };
  }, [onClose]);

  // Swiping up raises the queue; swiping down lowers it, then closes the player.
  const touchStart = (e: TouchEvent) => {
    const { clientX: x, clientY: y } = e.touches[0];
    start.current = { x, y, atTop: !list.current?.contains(e.target as Node) || list.current.scrollTop <= 0 };
  };
  const touchEnd = (e: TouchEvent) => {
    const from = start.current;
    start.current = null;
    if (!from || (e.target as Element).closest(".menu, .scrim")) return;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dy) < 60 || Math.abs(dy) < Math.abs(e.changedTouches[0].clientX - from.x)) return;
    if (dy < 0) setQueue(true);
    else if (from.atTop) {
      if (queue) setQueue(false);
      else onClose();
    }
  };

  return (
    <div
      className={queue ? "player queue-open" : "player"}
      role="dialog"
      aria-modal="true"
      aria-label="Current download"
      onTouchStart={touchStart}
      onTouchEnd={touchEnd}
    >
      <Glow jobs={jobs} />
      <button
        className="collapse"
        aria-label="Close"
        title="Close"
        autoFocus
        onClick={() => (queue ? setQueue(false) : onClose())}
      >
        <Icon name="expand" size={32} />
      </button>
      <div className="stage">
        {current ? (
          <NowPlaying job={current} jobs={jobs} onError={onError} />
        ) : (
          <section className="start">
            <Icon name="check" size={64} />
            <h1>All done</h1>
            <p>Nothing is left in the queue.</p>
          </section>
        )}
      </div>
      <section className="queue" aria-label="Queue">
        <button className="handle" aria-expanded={queue} onClick={() => setQueue(!queue)}>
          Up next{next.length > 0 && <span>{next.length}</span>}
        </button>
        <div className="entries" ref={list}>
          <QueueLists jobs={jobs} onError={onError} />
          {!next.length && <p className="empty">Nothing else is queued.</p>}
        </div>
      </section>
    </div>
  );
}
