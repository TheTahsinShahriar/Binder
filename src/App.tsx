import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { readText } from "@tauri-apps/plugin-clipboard-manager";
import icon from "../app-icon.svg";
import { Glow } from "./components/Glow";
import { Icon, type IconName } from "./components/Icon";
import { NowBar } from "./components/NowBar";
import { Player } from "./components/Player";
import { splitQueue } from "./components/Queue";
import { documentId, findLinks, isProfile } from "./lib/links";
import { transition } from "./lib/motion";
import { openProfile, stopLoading } from "./lib/profile";
import { enqueue, unqueue, useJobs } from "./lib/queue";
import { closeReader, read, useLastRead, useReaderOpen } from "./lib/reading";
import { readProfile } from "./lib/scribd";
import { getSettings } from "./lib/settings";
import { Downloads } from "./views/Downloads";
import { History } from "./views/History";
import { Profile } from "./views/Profile";
import { Settings } from "./views/Settings";

// Loaded the first time you read something, so it costs nothing at startup.
const Reader = lazy(() => import("./components/Reader").then((module) => ({ default: module.Reader })));

const VIEWS = [
  { id: "downloads", label: "Home", icon: "home" },
  { id: "history", label: "Library", icon: "bookmark" },
  { id: "settings", label: "Settings", icon: "person" },
] satisfies { id: string; label: string; icon: IconName }[];

type View = (typeof VIEWS)[number]["id"] | "profile";

export default function App() {
  const jobs = useJobs();
  const reading = useLastRead();
  const reader = useReaderOpen();
  const back = useCallback(() => window.history.back(), []);
  const [expanded, setExpanded] = useState(false);
  // Also a history entry, so that going back closes it.
  const expand = () => {
    window.history.pushState({ ...window.history.state, player: true }, "");
    transition("morphing", () => setExpanded(true));
  };
  const [view, setView] = useState<View>("downloads");
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  // The top bar is clear until the page scrolls under it.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 4);
    addEventListener("scroll", update, { passive: true });
    return () => removeEventListener("scroll", update);
  }, []);
  // How many documents have turned up while a profile is being read.
  const [found, setFound] = useState<number | null>(null);
  const scan = useRef<{ stop: AbortController; ids: Set<string> } | null>(null);

  const showProfile = useCallback((url: string) => {
    // A history entry, so that the phone's back gesture leaves the page.
    // Opened from the player or the reader, the profile takes their place.
    const over = window.history.state?.player || window.history.state?.reader;
    if (over) window.history.replaceState({ profile: true }, "");
    else if (!window.history.state?.profile) window.history.pushState({ profile: true }, "");
    setExpanded(false);
    closeReader();
    setView("profile");
    window.scrollTo(0, 0);
    void openProfile(url);
  }, []);
  useEffect(() => {
    const popped = (e: PopStateEvent) => {
      const player = Boolean(e.state?.player);
      if (player !== Boolean(document.querySelector(".player"))) transition("morphing", () => setExpanded(player));
      // Closing the full player over a profile leaves the profile as it was.
      if (e.state?.profile) return;
      stopLoading();
      setView((now) => (now === "profile" ? "downloads" : now));
    };
    addEventListener("popstate", popped);
    return () => removeEventListener("popstate", popped);
  }, []);

  const submit = useCallback(async (text: string) => {
    setView("downloads");
    const links = findLinks(text);
    if (!links.length) {
      setNotice("That isn't a Scribd document or profile link.");
      return;
    }
    setNotice("");
    setInput("");
    enqueue(links.filter((link) => !isProfile(link)).map((url) => ({ url })));

    const profiles = links.filter(isProfile);
    if (!profiles.length) return;
    // One profile on its own opens as a page to choose from, unless you always want all of it.
    if (profiles.length === 1 && getSettings().profiles === "ask") {
      showProfile(profiles[0]);
      return;
    }
    scan.current?.stop.abort();
    const current = { stop: new AbortController(), ids: new Set<string>() };
    scan.current = current;
    let total = 0;
    setFound(0);
    try {
      for (const link of profiles) {
        for await (const batch of readProfile(link, current.stop.signal)) {
          if (current.stop.signal.aborted) return;
          total += batch.length;
          setFound(total);
          // Downloading starts while the rest of the profile is still loading.
          enqueue(batch, getSettings().skipSaved).forEach((id) => current.ids.add(id));
        }
      }
      if (!total) setNotice("This profile has no public documents.");
      else if (!current.ids.size) setNotice(`All ${total} documents are already in your history.`);
    } catch (error) {
      if (!current.stop.signal.aborted) setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      if (scan.current === current) setFound(null);
    }
  }, [showProfile]);

  // Reads the link in the box, or else the one just copied, without saving anything.
  const readOnline = async () => {
    const text = input.trim() || (await readText().catch(() => ""));
    const url = findLinks(text).find((link) => !isProfile(link));
    if (!url) return setNotice("Copy or paste a document link to read it.");
    setNotice("");
    setInput("");
    const id = documentId(url)!;
    read(jobs.find((job) => job.id === id && job.status === "done") ?? { id, url, title: `Document ${id}`, cover: null, pages: 0 });
  };

  const stopProfile = () => {
    scan.current?.stop.abort();
    unqueue(scan.current?.ids ?? new Set());
    setFound(null);
  };

  // Pasting or dropping a link anywhere in the window starts it.
  useEffect(() => {
    const take = (event: Event, data: DataTransfer | null) => {
      if ((event.target as Element).closest?.("input")) return;
      const text = data?.getData("text") ?? "";
      if (!findLinks(text).length) return;
      if (getSettings().autoStart) void submit(text);
      else {
        setView("downloads");
        setInput(findLinks(text).join(" "));
      }
    };
    const paste = (e: ClipboardEvent) => take(e, e.clipboardData);
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      take(e, e.dataTransfer);
    };
    const over = (e: DragEvent) => {
      e.preventDefault();
      setDragging(true);
    };
    // relatedTarget is empty only when the pointer leaves the window.
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    addEventListener("paste", paste);
    addEventListener("drop", drop);
    addEventListener("dragover", over);
    addEventListener("dragleave", leave);
    return () => {
      removeEventListener("paste", paste);
      removeEventListener("drop", drop);
      removeEventListener("dragover", over);
      removeEventListener("dragleave", leave);
    };
  }, [submit]);

  // Optionally, pick up a link you copied elsewhere when you come back.
  useEffect(() => {
    const check = async () => {
      if (!getSettings().watchClipboard) return;
      const links = findLinks(await readText().catch(() => ""));
      const key = links.join(" ");
      if (!key || key === localStorage.getItem("clipboard")) return;
      localStorage.setItem("clipboard", key);
      void submit(key);
    };
    addEventListener("focus", check);
    return () => removeEventListener("focus", check);
  }, [submit]);

  // The page runs under the Android status bar; the app says how tall that is.
  useEffect(() => {
    const inset = () => {
      const top = window.BinderAndroid?.topInset?.();
      if (top !== undefined) document.documentElement.style.setProperty("--inset-top", `${top}px`);
    };
    inset();
    addEventListener("binder-insets", inset);
    return () => removeEventListener("binder-insets", inset);
  }, []);

  // Links shared to Binder from another Android app.
  useEffect(() => {
    const receive = () => {
      const text = window.BinderAndroid?.takeShared();
      if (text) void submit(text);
    };
    receive();
    addEventListener("binder-share", receive);
    return () => removeEventListener("binder-share", receive);
  }, [submit]);

  // Counts page switches, so the line across the top runs once for each.
  const [switches, setSwitches] = useState(0);
  const go = (next: View) => {
    if (next === view) return window.scrollTo(0, 0);
    setSwitches((count) => count + 1);
    transition("paging", () => {
      setView(next);
      setNotice("");
      window.scrollTo(0, 0);
    });
  };

  const pasteFromClipboard = async () => {
    const text = await readText().catch(() => "");
    if (text) void submit(text);
    else setNotice("The clipboard is empty. Copy a link first.");
  };

  // Switches, progress and badges take the current document's colour, like the glow behind them.
  const tone = splitQueue(jobs).current?.tone;
  // A grey cover has no colour to give, so Binder keeps its own.
  const accent = tone && tone.saturation >= 20 ? `hsl(${tone.hue} ${Math.max(tone.saturation, 55)}% 66%)` : "";
  useEffect(() => {
    const style = document.documentElement.style;
    if (accent) style.setProperty("--accent", accent);
    else style.removeProperty("--accent");
  }, [accent]);

  const active = jobs.filter((job) => job.status === "working" || job.status === "waiting").length;

  return (
    <>
      <Glow jobs={jobs} />
      {switches > 0 && <i key={switches} className="topline" aria-hidden="true" />}
      <header className={scrolled ? "scrolled" : undefined}>
        <button className="brand" onClick={() => go("downloads")}>
          <img src={icon} alt="" width={28} height={28} />
          Binder
        </button>
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) void submit(input);
            else void pasteFromClipboard();
          }}
        >
          <Icon name="link" />
          <input
            aria-label="Scribd link"
            placeholder="Paste a document or profile link"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => {
              // Several links would be squashed onto one line, so take them straight away.
              const text = e.clipboardData.getData("text");
              if (findLinks(text).length && getSettings().autoStart) {
                e.preventDefault();
                void submit(text);
              }
            }}
          />
          <button type="button" className="read" aria-label="Read without downloading" title="Read without downloading" onClick={() => void readOnline()}>
            <Icon name="read" size={22} />
          </button>
          <button className="primary">
            {input.trim() ? <><Icon name="download" size={20} /> Download</> : <><Icon name="paste" size={20} /> Paste</>}
          </button>
        </form>
      </header>

      <nav aria-label="Main">
        {VIEWS.map((item) => (
          <button key={item.id} aria-current={view === item.id ? "page" : undefined} onClick={() => go(item.id)}>
            <span className="glyph">
              <Icon name={item.icon} size={24} />
              {item.id === "downloads" && active > 0 && <b>{active > 99 ? "99+" : active}</b>}
            </span>
            {item.label}
          </button>
        ))}
      </nav>

      <main className={view}>
        {(found !== null || notice) && (
          <p className="notice" role="status">
            {found === null ? notice : (
              <>
                Reading the profile… {found} found
                <button className="outline" onClick={stopProfile}>Stop</button>
              </>
            )}
          </p>
        )}
        {view === "downloads" && <Downloads jobs={jobs} onError={setNotice} onProfile={showProfile} />}
        {view === "profile" && (
          <Profile jobs={jobs} onBack={() => window.history.back()} onDownload={() => window.history.back()} />
        )}
        {view === "history" && <History jobs={jobs} onNotice={setNotice} />}
        {view === "settings" && <Settings onImport={(text) => void submit(text)} />}
      </main>

      <NowBar jobs={jobs} floating={!expanded && view !== "downloads"} onOpen={expanded ? back : expand} onError={setNotice} onProfile={showProfile} />
      {expanded && <Player jobs={jobs} onClose={back} onError={setNotice} />}
      {reader && reading && (
        <Suspense>
          <Reader key={reading.doc.id} reading={reading} onClose={back} />
        </Suspense>
      )}
      {dragging && <div className="drop">Drop the link to save it</div>}
    </>
  );
}
