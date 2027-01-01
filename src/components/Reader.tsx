import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { enqueue, useJobs } from "../lib/queue";
import { describe, turnTo, type Reading } from "../lib/reading";
import { isAndroid, openPdf } from "../lib/save";
import { addText, onlineSource, savedSource, type Source } from "../lib/source";
import { Icon } from "./Icon";

const MIN = 0.5;
const MAX = 4;
const clamp = (zoom: number) => Math.min(MAX, Math.max(MIN, zoom));

/** One page, drawn only while it is near the screen. */
function Page({ source, number, width, ratio }: { source: Source; number: number; width: number; ratio: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [own, setOwn] = useState(ratio);

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: box.current!.parentElement!.parentElement,
      rootMargin: "150% 0px",
    });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const element = box.current!;
    if (!near) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | undefined;
    void source.page(number).then(async (page) => {
      if (cancelled) return;
      const natural = page.getViewport({ scale: 1 });
      setOwn(natural.height / natural.width);
      // Sharp on dense screens, without canvases too large for a phone.
      const viewport = page.getViewport({ scale: Math.min((width * devicePixelRatio) / natural.width, 4000 / natural.width) });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      task = page.render({ canvas, viewport });
      await task.promise;
      const words = document.createElement("div");
      words.className = "textLayer";
      element.style.setProperty("--natural", String(natural.width));
      element.replaceChildren(canvas, words);
      // A page that is only a scan has no words, and a picture is still a page.
      await addText(page, words).catch(() => words.remove());
    }).catch(() => {
      if (!cancelled) element.textContent = "This page didn't load. Scroll away and back to try again.";
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [source, number, width, near]);

  useEffect(() => {
    if (!near) box.current!.replaceChildren();
  }, [near]);

  return <div ref={box} className="sheet-page" style={{ width, height: width * own, "--shown": width } as CSSProperties} />;
}

export function Reader({ reading, onClose }: { reading: Reading; onClose: () => void }) {
  const { doc, page } = reading;
  const [source, setSource] = useState<Source | null>(null);
  // Read online, until it is saved: then the file is there for next time.
  const saved = useJobs().find((job) => job.id === doc.id);
  const path = doc.path ?? (saved?.status === "done" ? saved.path : undefined);
  const busy = saved?.status === "working" || saved?.status === "waiting";
  const opened = useRef(doc.path);
  const [ratio, setRatio] = useState(1.414);
  const [problem, setProblem] = useState("");
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState(innerWidth);
  const [typed, setTyped] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const pinch = useRef<{ apart: number; zoom: number } | null>(null);
  const start = useRef(page);
  const width = Math.round(Math.min(room, 900) * zoom);

  useEffect(() => {
    let cancelled = false;
    let made: Source | undefined;
    const open = async () => {
      if (opened.current) return savedSource(opened.current);
      const online = await onlineSource(doc.url);
      const { title, cover, author, pages } = online.doc;
      describe(doc.id, { title, cover, author, pages: pages.length });
      return online;
    };
    void open()
      .then(async (next) => {
        made = next;
        if (cancelled) return next.close();
        const first = (await next.page(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        setRatio(first.height / first.width);
        setSource(next);
      })
      .catch((error) => {
        if (cancelled) return;
        setProblem(opened.current ? "That file has been moved or deleted." : error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
      made?.close();
    };
  }, [doc.id, doc.url]);

  const goTo = (number: number) => {
    const target = scroller.current?.querySelectorAll<HTMLElement>(".sheet-page")[number - 1];
    if (target) scroller.current!.scrollTop = target.offsetTop;
  };
  useEffect(() => {
    const turn = (e: Event) => goTo((e as CustomEvent<number>).detail);
    addEventListener("binder-page", turn);
    return () => removeEventListener("binder-page", turn);
  }, []);
  // Carry on where you stopped.
  useLayoutEffect(() => {
    if (source) goTo(start.current);
  }, [source]);

  // Zooming keeps you at the same place in the document.
  const held = useRef(width);
  useLayoutEffect(() => {
    const view = scroller.current!;
    const by = width / held.current;
    held.current = width;
    view.scrollTop *= by;
    view.scrollLeft = (view.scrollLeft + view.clientWidth / 2) * by - view.clientWidth / 2;
  }, [width]);

  useEffect(() => {
    const view = scroller.current!;
    const resize = new ResizeObserver(() => setRoom(view.clientWidth));
    resize.observe(view);
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom((now) => clamp(now * Math.exp(-e.deltaY / 500)));
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    view.addEventListener("wheel", wheel, { passive: false });
    addEventListener("keydown", key);
    view.focus();
    document.documentElement.style.overflow = "hidden";
    return () => {
      resize.disconnect();
      view.removeEventListener("wheel", wheel);
      removeEventListener("keydown", key);
      document.documentElement.style.overflow = "";
    };
  }, [onClose]);

  const scrolled = () => {
    const view = scroller.current!;
    const middle = view.scrollTop + view.clientHeight / 2;
    let number = 0;
    for (const element of view.querySelectorAll<HTMLElement>(".sheet-page")) {
      if (element.offsetTop > middle) break;
      number++;
    }
    if (number) turnTo(number);
  };

  const apart = (touches: React.TouchList) =>
    Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

  return (
    <div className="reader" role="dialog" aria-modal="true" aria-label={doc.title}>
      <div className="reader-bar">
        <button aria-label="Close" title="Close" onClick={onClose}>
          <Icon name="back" size={24} />
        </button>
        <strong>{doc.title}</strong>
        {source && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              goTo(Math.min(source.count, Math.max(1, Number(typed) || page)));
              setTyped(null);
              scroller.current!.focus();
            }}
          >
            <input
              aria-label="Page number"
              inputMode="numeric"
              value={typed ?? page}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setTyped(e.target.value)}
              onBlur={() => setTyped(null)}
            />
            <span>/ {source.count}</span>
          </form>
        )}
        <button className="zoom" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom(clamp(zoom / 1.25))}>
          <Icon name="zoomOut" size={24} />
        </button>
        <button className="zoom" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom(clamp(zoom * 1.25))}>
          <Icon name="zoomIn" size={24} />
        </button>
        {path ? (
          <>
            <button
              aria-label="Open in another app"
              title="Open in another app"
              onClick={() => void openPdf(path).catch(() => setProblem("That file has been moved or deleted."))}
            >
              <Icon name="openInNew" size={24} />
            </button>
            {isAndroid && window.BinderAndroid && (
              <button aria-label="Share PDF" onClick={() => window.BinderAndroid!.share(path)}>
                <Icon name="share" size={24} />
              </button>
            )}
          </>
        ) : (
          <button
            aria-label={busy ? "Saving the PDF" : "Save as PDF"}
            title={busy ? "Saving the PDF" : "Save as PDF"}
            disabled={busy}
            onClick={() => void enqueue([{ url: doc.url, title: doc.title, cover: doc.cover ?? undefined }])}
          >
            <Icon name="download" size={24} />
          </button>
        )}
      </div>
      <div
        className="reader-scroll"
        ref={scroller}
        tabIndex={0}
        onScroll={scrolled}
        onTouchStart={(e) => {
          if (e.touches.length === 2) pinch.current = { apart: apart(e.touches), zoom };
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinch.current)
            setZoom(clamp((pinch.current.zoom * apart(e.touches)) / pinch.current.apart));
        }}
        onTouchEnd={() => (pinch.current = null)}
      >
        <div className="reader-pages" style={{ width }}>
          {source &&
            Array.from({ length: source.count }, (_, i) => (
              <Page key={i} source={source} number={i + 1} width={width} ratio={ratio} />
            ))}
        </div>
        {!source && <p className="empty">{problem || "Opening…"}</p>}
      </div>
    </div>
  );
}
