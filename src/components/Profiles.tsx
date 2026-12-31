import { Cover } from "./Cover";
import { forgetProfile, useSeenProfiles } from "../lib/profile";
import { Icon } from "./Icon";

/** Profiles opened before. Opening one again shows what is new. */
export function Profiles({ onOpen }: { onOpen: (url: string) => void }) {
  const profiles = useSeenProfiles();
  if (!profiles.length) return null;

  return (
    <section className="profiles">
      <div className="bar">
        <h2>Profiles</h2>
      </div>
      <ul className="list">
        {profiles.map((profile) => (
          <li key={profile.url} className="doc">
            <div className="page">
              <button className="cover" onClick={() => onOpen(profile.url)} aria-label={`Open ${profile.name}`}>
                {profile.cover ? <Cover src={profile.cover} /> : <Icon name="file" size={24} />}
              </button>
            </div>
            <button className="info" onClick={() => onOpen(profile.url)}>
              <h3>{profile.name}</h3>
              <p>{profile.count} documents</p>
            </button>
            <div className="actions">
              <button className="more" aria-label={`Forget ${profile.name}`} title="Forget" onClick={() => forgetProfile(profile.url)}>
                <Icon name="close" size={24} />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
