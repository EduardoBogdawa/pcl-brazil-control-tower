// Personal settings are kept per signed-in user so people sharing a browser don't overwrite each other.
let user = '';

export function setStorageUser(name) {
  user = String(name == null ? '' : name).trim().toLowerCase().replace(/\s+/g, ' ');
}

export function userKey(base) { return user ? base + ':' + user : base; }

// Reads the user-scoped value, copying the old browser-wide value over the first time.
export function readUserItem(base) {
  try {
    const key = userKey(base);
    const v = localStorage.getItem(key);
    if (v != null || key === base) return v;
    const old = localStorage.getItem(base);
    if (old != null) localStorage.setItem(key, old);
    return old;
  } catch {
    return null;
  }
}

export function writeUserItem(base, value) {
  try { localStorage.setItem(userKey(base), value); } catch { /* optional */ }
}
