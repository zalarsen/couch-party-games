const key = 'couch-oscar-cafe-v1';
const cookieLimit = 3700;
const maxAge = 60 * 60 * 24 * 365;

function readJson(serialized) {
  try {
    return JSON.parse(serialized);
  } catch {
    return null;
  }
}

function encode(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decode(value) {
  try {
    return readJson(new TextDecoder().decode(Uint8Array.from(atob(value), char => char.charCodeAt(0))));
  } catch {
    return null;
  }
}

function cookieValue(data) {
  const full = encode(data);
  if (full.length <= cookieLimit) return {value: full, limited: false};
  // A compact backup can restart an in-progress shift while preserving its campaign ledger.
  const {resume, history, ...progress} = data;
  const compact = {
    ...progress, cookieLimited: true,
    ledger: history.map(({day, stars}) => day.toString(36) + stars).join('.'),
    cats: progress.cats.map(({id, food, joy, trust}) => ({id, food, joy, trust})),
  };
  if (resume?.phase === 'shop') {
    compact.resume = {phase: 'shop', time: resume.time, stats: resume.stats, dishes: resume.dishes, orders: []};
  }
  const small = encode(compact);
  if (small.length <= cookieLimit) return {value: small, limited: true};
  // Long After Hours runs can accumulate more portraits than one cookie can hold.
  for (let count = Math.min(compact.adopted.length, 80); ; count = Math.max(0, count - 10)) {
    const backup = encode({...compact, adopted: count ? compact.adopted.slice(-count) : []});
    if (backup.length <= cookieLimit) return {value: backup, limited: true};
    if (!count) break;
  }
  return null;
}

export function createCheckpointStore({normalize, document, location, getStorage, now = Date.now}) {
  const path = new URL('./', location.href).pathname;
  const attributes = '; Path=' + path + '; Max-Age=' + maxAge + '; SameSite=Lax' +
    (location.protocol === 'https:' ? '; Secure' : '');

  function candidates() {
    let local;
    let cookie;
    try {
      local = readJson(getStorage().getItem(key));
    } catch {
      // A browser may disable either storage mechanism independently.
    }
    try {
      const prefix = key + '=';
      const entry = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
      if (entry) cookie = decode(entry.slice(prefix.length));
    } catch {
      // The game can still use local storage when cookies are unavailable.
    }
    return [local, cookie].flatMap(raw => {
      if (typeof raw?.ledger === 'string') {
        raw.history = raw.ledger.split('.').filter(entry => /^[0-9a-z]+[0-3]$/.test(entry))
          .map(entry => ({day: Number.parseInt(entry.slice(0, -1), 36), stars: Number(entry.at(-1))}));
      }
      const save = normalize(raw);
      return Number.isInteger(save.day)
        ? [{save, limited: raw.cookieLimited === true, revision: Number.isSafeInteger(raw.savedAt) && raw.savedAt > 0 ? raw.savedAt : 0}]
        : [];
    }).sort((a, b) => b.revision - a.revision);
  }

  let revision = 0;
  return {
    load() {
      const latest = candidates()[0];
      revision = latest?.revision ?? 0;
      return {save: latest?.save ?? {}, limited: latest?.limited ?? false};
    },
    save(snapshot) {
      if ((candidates()[0]?.revision ?? 0) > revision) return 'conflict';
      const savedAt = Math.max(now(), revision + 1);
      const data = {...snapshot, savedAt};
      let localSaved = false;
      let cookieSaved = false;
      let limited = false;
      try {
        getStorage().setItem(key, JSON.stringify(data));
        localSaved = true;
      } catch {
        // A cookie can still preserve progress when local storage is full.
      }
      try {
        const backup = cookieValue(data);
        if (backup) {
          const {value} = backup;
          limited = backup.limited;
          document.cookie = key + '=' + value + attributes;
          cookieSaved = document.cookie.split(';').some(part => part.trim() === key + '=' + value);
        }
      } catch {
        // Cookie writes may be blocked by browser settings.
      }
      if (localSaved || cookieSaved) revision = savedAt;
      return localSaved ? 'saved' : cookieSaved ? (limited ? 'limited' : 'saved') : 'unavailable';
    },
  };
}
