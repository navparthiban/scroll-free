// Locks a record with a passcode. The passcode itself is never saved.

const toText = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function keyFrom(passcode, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function makeLock(key, salt) {
  return {
    async seal(record) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const bytes = new TextEncoder().encode(JSON.stringify(record));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
      return { salt: toText(salt), iv: toText(iv), data: toText(data) };
    },
  };
}

export async function createLock(passcode) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return makeLock(await keyFrom(passcode, salt), salt);
}

// Throws if the passcode is wrong.
export async function openLock(box, passcode) {
  const salt = toBytes(box.salt);
  const key = await keyFrom(passcode, salt);
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(box.iv) }, key, toBytes(box.data));
  return { lock: makeLock(key, salt), data: JSON.parse(new TextDecoder().decode(bytes)) };
}

export function isLocked(box) {
  return ['salt', 'iv', 'data'].every((part) => typeof box?.[part] === 'string');
}
