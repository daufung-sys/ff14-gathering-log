function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array | null {
  try {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Encodes a player's nickname and checked item IDs into a compact URL-safe share code:
 * v1.<base64url(utf8(name))>.<base64url(bitset)>
 */
export function encodeShareCode(
  name: string,
  checkedIds: number[],
  allTrackableIds: number[]
): string {
  const safeName = (name.trim() || '冒險者').slice(0, 24);
  const nameBytes = textEncoder.encode(safeName);
  const byteLen = Math.ceil(allTrackableIds.length / 8);
  const bitset = new Uint8Array(byteLen);
  const checkedSet = new Set(checkedIds);

  for (let i = 0; i < allTrackableIds.length; i++) {
    if (checkedSet.has(allTrackableIds[i])) {
      bitset[i >> 3] |= 1 << (i & 7);
    }
  }

  return `v1.${bytesToBase64Url(nameBytes)}.${bytesToBase64Url(bitset)}`;
}

/**
 * Extracts and decodes either a full URL containing `#share=...` or a raw `v1....` share code.
 */
export function decodeShareCode(
  input: string,
  allTrackableIds: number[]
): { name: string; checkedIds: number[]; rawCode: string } | null {
  let raw = input.trim();
  if (!raw) return null;

  const hashIdx = raw.indexOf('#');
  try {
    if (hashIdx >= 0) {
      const hash = raw.slice(hashIdx + 1);
      const match = hash.match(/(?:^|&)share=([^&]+)/);
      if (match) {
        raw = decodeURIComponent(match[1]);
      }
    } else if (raw.startsWith('share=')) {
      raw = decodeURIComponent(raw.slice(6));
    }
  } catch {
    return null;
  }

  const parts = raw.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;

  const nameBytes = base64UrlToBytes(parts[1]);
  const bitset = base64UrlToBytes(parts[2]);
  if (!nameBytes || !bitset) return null;

  const expectedByteLen = Math.ceil(allTrackableIds.length / 8);
  if (bitset.length > expectedByteLen + 8) return null;

  const name = textDecoder.decode(nameBytes).trim().slice(0, 24) || '好友';
  const checkedIds: number[] = [];
  const limit = Math.min(allTrackableIds.length, bitset.length * 8);
  for (let i = 0; i < limit; i++) {
    if ((bitset[i >> 3] & (1 << (i & 7))) !== 0) {
      checkedIds.push(allTrackableIds[i]);
    }
  }

  return { name, checkedIds, rawCode: raw };
}

export function buildShareUrl(code: string): string {
  return `${window.location.origin}${window.location.pathname}#share=${code}`;
}
