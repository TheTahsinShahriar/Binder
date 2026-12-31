import { useEffect, useState, type ReactNode } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { open } from "@tauri-apps/plugin-dialog";
import { setFolder, useFolder } from "../lib/queue";
import { isAndroid } from "../lib/save";
import { setSettings, useSettings } from "../lib/settings";

const COUNTS = [1, 2, 3, 4, 6];

const Row = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <div className="row">
    <div>
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
    </div>
    {children}
  </div>
);

const Switch = ({ label, on, change }: { label: string; on: boolean; change: (on: boolean) => void }) => (
  <input type="checkbox" role="switch" className="switch" aria-label={label} checked={on} onChange={(e) => change(e.target.checked)} />
);

export function Settings({ onImport }: { onImport: (text: string) => void }) {
  const { parallel, idInName, skipSaved, profiles, autoStart, watchClipboard, profileFolders } = useSettings();
  const folder = useFolder();
  const [version, setVersion] = useState("");
  useEffect(() => void getVersion().then(setVersion, () => {}), []);

  const chooseFolder = async () => {
    const picked = await open({ directory: true, recursive: true, title: "Save PDFs in" });
    if (picked) setFolder(picked);
  };

  return (
    <>
      <div className="bar">
        <h2>Settings</h2>
      </div>
      <section className="card">
        <Row title="Downloads at once" hint="More is faster for short documents and uses more memory.">
          <div className="segmented" role="group" aria-label="Downloads at once">
            {COUNTS.map((n) => (
              <button key={n} aria-pressed={parallel === n} onClick={() => setSettings({ parallel: n })}>
                {n}
              </button>
            ))}
          </div>
        </Row>
        <Row title="Save to" hint={isAndroid ? "The Downloads folder on this phone." : (folder ?? "Your Downloads folder")}>
          {!isAndroid && <button className="outline" onClick={chooseFolder}>Change</button>}
        </Row>
        <Row title="Profile links" hint="Choose documents from a list, or download everything straight away.">
          <div className="segmented" role="group" aria-label="Profile links">
            {(["ask", "all"] as const).map((value) => (
              <button key={value} aria-pressed={profiles === value} onClick={() => setSettings({ profiles: value })}>
                {value === "ask" ? "Let me choose" : "Download all"}
              </button>
            ))}
          </div>
        </Row>
        <Row title="Start on paste" hint="A pasted link downloads without pressing Download.">
          <Switch label="Start on paste" on={autoStart} change={(on) => setSettings({ autoStart: on })} />
        </Row>
        <Row title="Pick up copied links" hint="Takes a Scribd link from the clipboard when you come back to Binder.">
          <Switch label="Pick up copied links" on={watchClipboard} change={(on) => setSettings({ watchClipboard: on })} />
        </Row>
        <Row title="A folder for each profile" hint="Keeps a profile's documents together, named after it.">
          <Switch label="A folder for each profile" on={profileFolders} change={(on) => setSettings({ profileFolders: on })} />
        </Row>
        <Row title="Skip saved documents" hint="A profile only downloads what is not in your history.">
          <Switch label="Skip saved documents" on={skipSaved} change={(on) => setSettings({ skipSaved: on })} />
        </Row>
        <Row title="Add the Scribd ID to file names">
          <Switch label="Add the Scribd ID to file names" on={idInName} change={(on) => setSettings({ idInName: on })} />
        </Row>
        <Row title="Import links" hint="Queue every Scribd link in a text or CSV file.">
          <label className="outline">
            Choose file
            <input
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void file?.text().then(onImport);
              }}
            />
          </label>
        </Row>
      </section>
      <p className="version">Binder {version}</p>
    </>
  );
}
