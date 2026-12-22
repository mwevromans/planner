import { useEffect, useState } from 'react';
import { api, type SyncStatus } from '../../api';
import { Avatar } from '../../components/Avatar';

import { AVATARS, AVATAR_COLORS } from '../../icons';
import type { Profile } from '../../types';
import { isWallDevice, setWallDevice } from '../../wall';

export function Family({ profiles, onChanged }: { profiles: Profile[]; onChanged: () => void }) {
  const [edit, setEdit] = useState<Profile | 'new' | null>(null);
  return (
    <div className="section">
      <SyncBox profiles={profiles} />
      <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>👨‍👩‍👧‍👦 Gezin</h2>
        {profiles.map((p) => (
          <div key={p.id} className="list-item" style={{ boxShadow: 'none', background: '#fffdf5' }}>
            <Avatar profile={p} size={40} />
            <span className="body">
              <div className="title">{p.name}</div>
              <div className="sub">{p.role === 'parent' ? 'Ouder' : p.role === 'family' ? 'Het hele gezin' : 'Kind'}{p.role === 'kid' ? ` · weergave ${p.density === 'simple' ? 'simpel' : 'normaal'}` : ''}{p.hasPin ? ' · 🔒 pincode' : ''}{p.role !== 'family' ? (p.tag ? ` · agenda-tag (${p.tag})` : ' · geen agenda-tag') : ''}</div>
            </span>
            <button className="btn btn-small" onClick={() => setEdit(p)}>✏️</button>
          </div>
        ))}
        <button className="btn btn-primary" onClick={() => setEdit('new')}>＋ Gezinslid</button>
      </div>
      <DeviceBox />
      {edit && (
        <div className="overlay" onClick={() => setEdit(null)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <ProfileForm initial={edit === 'new' ? undefined : edit} onDone={() => { setEdit(null); onChanged(); }} />
          </div>
        </div>
      )}
    </div>
  );
}

function DeviceBox() {
  const [wall, setWall] = useState(isWallDevice);
  return (
    <div className="box form">
      <h2>📌 Dit apparaat</h2>
      <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <input type="checkbox" checked={wall} onChange={(e) => { setWallDevice(e.target.checked); setWall(e.target.checked); }} /> Vast gezinsscherm: open altijd met Vandaag
      </label>
      <p className="muted" style={{ margin: 0, fontWeight: 600 }}>Geldt alleen voor dit apparaat. Zet het aan vanuit het icoon op het beginscherm, niet vanuit Safari.</p>
    </div>
  );
}

function ProfileForm({ initial, onDone }: { initial?: Profile; onDone: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [avatar, setAvatar] = useState(initial?.avatar ?? AVATARS[2]);
  const [color, setColor] = useState(initial?.color ?? '#bae6fd');
  const [role, setRole] = useState<'kid' | 'parent' | 'family'>(initial?.role ?? 'kid');
  const [density, setDensity] = useState<'simple' | 'normal'>(initial?.density ?? 'normal');
  const [pin, setPin] = useState('');
  const [clearPin, setClearPin] = useState(false);
  const [tag, setTag] = useState(initial?.tag ?? '');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Geef een naam');
    if (pin && !/^\d{4,6}$/.test(pin)) return setError('Pincode is 4 tot 6 cijfers');
    const body: Partial<Profile> & { pin?: string | null } = { name: name.trim(), avatar, color, density, tag: tag.trim() || null };
    if (role !== 'family') { body.role = role; if (pin) body.pin = pin; else if (clearPin) body.pin = null; }
    try {
      if (initial) await api.updateProfile(initial.id, body); else await api.createProfile(body);
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Er ging iets mis'); }
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="panel-head"><Avatar profile={{ avatar, color }} size={64} /><h2>{initial ? initial.name : 'Nieuw gezinslid'}</h2></div>
      <label>Naam<input type="text" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
      <label>Avatar</label>
      <div className="icon-picker"><div className="grid">{AVATARS.map((a) => <button type="button" key={a} className={a === avatar ? 'on' : ''} onClick={() => setAvatar(a)}>{a}</button>)}</div></div>
      <label>Kleur</label>
      <div className="color-picker" style={{ flexWrap: 'wrap' }}>
        {AVATAR_COLORS.map((c) => <button type="button" key={c} className={c === color ? 'on' : ''} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />)}
      </div>
      {initial?.role !== 'family' && <><label>Rol</label>
      <div className="segmented">
        <button type="button" className={role === 'kid' ? 'on' : ''} onClick={() => setRole('kid')}>Kind</button>
        <button type="button" className={role === 'parent' ? 'on' : ''} onClick={() => setRole('parent')}>Ouder</button>
      </div></>}
      {role === 'kid' && (
        <>
          <label>Weergave</label>
          <div className="segmented">
            <button type="button" className={density === 'normal' ? 'on' : ''} onClick={() => setDensity('normal')}>Normaal</button>
            <button type="button" className={density === 'simple' ? 'on' : ''} onClick={() => setDensity('simple')}>Simpel (grote icoontjes)</button>
          </div>
        </>
      )}
      {role !== 'family' && (
        <label>Agenda-tag: letter(s) tussen haakjes achter een Apple-afspraak, bijv. "s" voor "(s)"
          <input type="text" value={tag} onChange={(e) => setTag(e.target.value.toLowerCase())} maxLength={10} placeholder="bijv. s" style={{ maxWidth: 140 }} />
        </label>
      )}
      {role !== 'family' && <label>{initial?.hasPin ? 'Nieuwe pincode (leeg = laten staan)' : 'Pincode (optioneel voor kind, verplicht voor ouder)'}
        <input type="text" inputMode="numeric" pattern="\d*" value={pin} onChange={(e) => setPin(e.target.value)} maxLength={6} />
      </label>}
      {initial?.hasPin && role === 'kid' && (
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><input type="checkbox" checked={clearPin} onChange={(e) => setClearPin(e.target.checked)} /> Pincode verwijderen</label>
      )}
      {error && <div className="error">{error}</div>}
      <div style={{ display: 'flex', gap: 10 }}>
        {initial && initial.role !== 'family' && <button type="button" className="btn btn-bad" onClick={async () => { if (confirm(`${initial.name} verwijderen? Alle kaarten gaan mee.`)) { try { await api.deleteProfile(initial.id); onDone(); } catch (err) { setError(err instanceof Error ? err.message : 'Lukt niet'); } } }}>🗑️</button>}
        <button type="button" className="btn" onClick={onDone} style={{ flex: 1 }}>Annuleren</button>
        <button type="submit" className="btn btn-primary" style={{ flex: 2 }}>Opslaan</button>
      </div>
    </form>
  );
}

function SyncBox({ profiles }: { profiles: Profile[] }) {
  const tags = profiles.filter((p) => p.tag).map((p) => ({ name: p.name, tag: p.tag! }));
  const [st, setSt] = useState<SyncStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api.syncStatus().then(setSt).catch(() => undefined);
  useEffect(() => { load(); }, []);
  if (!st) return null;
  const when = st.lastSync ? new Date(st.lastSync).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' }) : 'nog niet';
  return (
    <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2> Apple-agenda</h2>
      {!st.configured && (
        <p className="muted" style={{ margin: 0, fontWeight: 600 }}>
          Niet gekoppeld. Zet CALDAV_USER, CALDAV_PASSWORD en CALDAV_CALENDARS in het .env-bestand naast docker-compose.yml en herstart de container. Zie README.
        </p>
      )}
      {st.configured && (
        <>
          <p className="muted" style={{ margin: 0, fontWeight: 600 }}>
            Agenda{st.calendars.length > 1 ? "'s" : ''} {st.calendars.map((c) => `"${c}"`).join(', ')} · {st.count} afspraakdagen · laatste sync {when}
            {st.running ? ' · bezig…' : ''}
          </p>
          {st.lastError && <div className="error">Laatste fout: {st.lastError}</div>}
          <p className="muted" style={{ margin: 0, fontWeight: 600 }}>
            Zet een tag tussen haakjes achter de titel in Apple om een afspraak op iemands bord te zetten, bijv. "(s)" of "(l & e)". Zonder tag komt hij op Gezin.
            Tags: {tags.length ? tags.map((t) => `${t.name} (${t.tag})`).join(', ') : 'nog geen ingesteld'}. Aanpassen via ✏️ bij een gezinslid.
          </p>
          <button className="btn btn-small" disabled={busy} onClick={async () => { setBusy(true); try { setSt(await api.syncNow()); } finally { setBusy(false); } }}>🔄 Nu synchroniseren</button>
        </>
      )}
    </div>
  );
}
