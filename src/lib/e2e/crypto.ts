const CHUNK_SIZE = 1048576;
const TAG_SIZE = 16;
const SEALED_CHUNK_SIZE = CHUNK_SIZE + TAG_SIZE;
const HEADER_SIZE = 36;
const MAGIC = new Uint8Array([0x52, 0x32, 0x45, 0x31]);
const ZERO_SALT = new Uint8Array(32);
const RECOVERY_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const KEY_CHECK_TEXT = "r2e1-key-check";
const ENCRYPTED_TYPE = "application/octet-stream";

export const MAX_NAME_BYTES = 163;

export type DriveKey = {
  master: CryptoKey;
  nameEncryption: CryptoKey;
  nameNonce: CryptoKey;
  keyCheck: CryptoKey;
};

const utf8 = (text: string) => new TextEncoder().encode(text);

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromBase64Url = (text: string) => {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const deriveFromMaster = (
  master: CryptoKey,
  salt: Uint8Array<ArrayBuffer>,
  info: string,
  algorithm: AesKeyGenParams | HmacImportParams,
  usages: KeyUsage[],
) =>
  crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: utf8(info) },
    master,
    algorithm,
    false,
    usages,
  );

const AES_256: AesKeyGenParams = { name: "AES-GCM", length: 256 };

export const importDriveKey = async (rawKey: Uint8Array<ArrayBuffer>): Promise<DriveKey> => {
  const master = await crypto.subtle.importKey("raw", rawKey, "HKDF", false, ["deriveKey"]);
  const [nameEncryption, nameNonce, keyCheck] = await Promise.all([
    deriveFromMaster(master, ZERO_SALT, "r2e1/name/enc", AES_256, ["encrypt", "decrypt"]),
    deriveFromMaster(
      master,
      ZERO_SALT,
      "r2e1/name/mac",
      { name: "HMAC", hash: "SHA-256", length: 256 },
      ["sign"],
    ),
    deriveFromMaster(master, ZERO_SALT, "r2e1/check", AES_256, ["encrypt", "decrypt"]),
  ]);
  return { master, nameEncryption, nameNonce, keyCheck };
};

export const formatRecoveryKey = (rawKey: Uint8Array) => {
  let bits = "";
  for (const byte of rawKey) bits += byte.toString(2).padStart(8, "0");
  let letters = "";
  for (let index = 0; index < bits.length; index += 5) {
    letters += RECOVERY_ALPHABET[parseInt(bits.slice(index, index + 5).padEnd(5, "0"), 2)];
  }
  return letters.match(/.{1,4}/g)!.join("-");
};

export const parseRecoveryKey = (text: string) => {
  const letters = text.toUpperCase().replace(/[^A-Z2-7]/g, "");
  if (letters.length !== 52) return null;
  const bits = Array.from(letters, (letter) =>
    RECOVERY_ALPHABET.indexOf(letter).toString(2).padStart(5, "0"),
  ).join("");
  const rawKey = new Uint8Array(32);
  for (let index = 0; index < 32; index++) {
    rawKey[index] = parseInt(bits.slice(index * 8, index * 8 + 8), 2);
  }
  return rawKey;
};

export const createRecoveryKey = () => {
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const recoveryKey = formatRecoveryKey(rawKey);
  rawKey.fill(0);
  return recoveryKey;
};

export const driveKeyFromRecoveryKey = async (recoveryKey: string) => {
  const rawKey = parseRecoveryKey(recoveryKey);
  if (!rawKey) return null;
  try {
    return await importDriveKey(rawKey);
  } finally {
    rawKey.fill(0);
  }
};

export const makeKeyCheck = async (key: DriveKey) => {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    key.keyCheck,
    utf8(KEY_CHECK_TEXT),
  );
  return toBase64Url(new Uint8Array([...nonce, ...new Uint8Array(sealed)]));
};

export const verifyKeyCheck = async (key: DriveKey, check: string) => {
  const bytes = fromBase64Url(check);
  if (!bytes || bytes.length < 12 + TAG_SIZE) return false;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.subarray(0, 12) },
      key.keyCheck,
      bytes.subarray(12),
    );
    return new TextDecoder().decode(plain) === KEY_CHECK_TEXT;
  } catch {
    return false;
  }
};

export const isNameTooLong = (name: string) => utf8(name).length > MAX_NAME_BYTES;

export const nameError = (name: string) => {
  if (name.trim() === "") return "Name cannot be empty.";
  if (name.includes("/")) return "Name cannot contain /.";
  if (name === "." || name === "..") return "Name cannot be . or ..";
  if (isNameTooLong(name)) return `Name is too long: use at most ${MAX_NAME_BYTES} bytes.`;
  return null;
};

export const encryptName = async (key: DriveKey, name: string) => {
  const error = nameError(name);
  if (error) throw new Error(error);
  const plain = utf8(name);
  const mac = await crypto.subtle.sign("HMAC", key.nameNonce, plain);
  const nonce = new Uint8Array(mac, 0, 12);
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    key.nameEncryption,
    plain,
  );
  return toBase64Url(new Uint8Array([...nonce, ...new Uint8Array(sealed)]));
};

export const decryptName = async (key: DriveKey, segment: string) => {
  const bytes = fromBase64Url(segment);
  if (!bytes || bytes.length < 12 + TAG_SIZE) return segment;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.subarray(0, 12) },
      key.nameEncryption,
      bytes.subarray(12),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return segment;
  }
};

const isSystemPath = (path: string) => path === "" || path.startsWith(".");

export const encryptPath = async (key: DriveKey, path: string) => {
  if (isSystemPath(path)) return path;
  const segments = await Promise.all(path.split("/").map((segment) => encryptName(key, segment)));
  return segments.join("/");
};

export const decryptPath = async (key: DriveKey, path: string) => {
  if (isSystemPath(path)) return path;
  const segments = await Promise.all(path.split("/").map((segment) => decryptName(key, segment)));
  return segments.join("/");
};

export const encryptedSize = (size: number) =>
  HEADER_SIZE + size + TAG_SIZE * Math.max(1, Math.ceil(size / CHUNK_SIZE));

const chunkNonce = (index: number, isLast: boolean) => {
  const nonce = new Uint8Array(12);
  new DataView(nonce.buffer).setBigUint64(3, BigInt(index));
  nonce[11] = isLast ? 1 : 0;
  return nonce;
};

const fileKey = (key: DriveKey, salt: Uint8Array<ArrayBuffer>, objectKey: string) =>
  deriveFromMaster(key.master, salt, `r2e1/file/${objectKey}`, AES_256, ["encrypt", "decrypt"]);

export const createEncryptor = async (key: DriveKey, objectKey: string, data: Blob) => {
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const chunkKey = await fileKey(key, salt, objectKey);
  const chunkCount = Math.max(1, Math.ceil(data.size / CHUNK_SIZE));
  const header = new Blob([MAGIC, salt]);

  const sealedLength = (index: number) =>
    Math.min(CHUNK_SIZE, data.size - index * CHUNK_SIZE) + TAG_SIZE;

  const sealChunk = async (index: number) => {
    const chunk = await data.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE).arrayBuffer();
    const iv = chunkNonce(index, index === chunkCount - 1);
    return new Blob([await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chunkKey, chunk)]);
  };

  // a chunk split across two parts is sealed once and shared, since sealing it again from changed bytes would reuse its nonce
  const splitChunks = new Map<number, { sealed: Promise<Blob>; usedBytes: number }>();
  const sealedChunk = (index: number, from: number, to: number) => {
    const length = sealedLength(index);
    if (from === 0 && to === length) return sealChunk(index);
    const split = splitChunks.get(index) ?? { sealed: sealChunk(index), usedBytes: 0 };
    split.usedBytes += to - from;
    if (split.usedBytes < length) splitChunks.set(index, split);
    else splitChunks.delete(index);
    return split.sealed;
  };

  const slice = async (start: number, end: number, signal?: AbortSignal) => {
    const parts: BlobPart[] = [header.slice(start, end)];
    const firstChunk = Math.max(0, Math.floor((start - HEADER_SIZE) / SEALED_CHUNK_SIZE));
    for (let index = firstChunk; index < chunkCount; index++) {
      const chunkStart = HEADER_SIZE + index * SEALED_CHUNK_SIZE;
      if (chunkStart >= end) break;
      signal?.throwIfAborted();
      const from = Math.max(0, start - chunkStart);
      const to = Math.min(sealedLength(index), end - chunkStart);
      const sealed = await sealedChunk(index, from, to);
      parts.push(sealed.slice(from, to));
    }
    return new Blob(parts, { type: ENCRYPTED_TYPE });
  };

  return { size: encryptedSize(data.size), slice };
};

export const encryptBlob = async (
  key: DriveKey,
  objectKey: string,
  data: Blob,
  signal?: AbortSignal,
) => {
  const encryptor = await createEncryptor(key, objectKey, data);
  return encryptor.slice(0, encryptor.size, signal);
};

export const decryptBlob = async (
  key: DriveKey,
  objectKey: string,
  data: ArrayBuffer | Blob,
  type = "",
) => {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const header = new Uint8Array(await blob.slice(0, HEADER_SIZE).arrayBuffer());
  const bodySize = blob.size - HEADER_SIZE;
  if (bodySize < TAG_SIZE || MAGIC.some((byte, index) => header[index] !== byte)) {
    throw new Error("Not an encrypted drive file");
  }
  const chunkKey = await fileKey(key, header.slice(4, HEADER_SIZE), objectKey);
  const chunkCount = Math.ceil(bodySize / SEALED_CHUNK_SIZE);
  const parts: BlobPart[] = [];
  for (let index = 0; index < chunkCount; index++) {
    const start = HEADER_SIZE + index * SEALED_CHUNK_SIZE;
    const sealed = await blob.slice(start, start + SEALED_CHUNK_SIZE).arrayBuffer();
    const iv = chunkNonce(index, index === chunkCount - 1);
    parts.push(new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv }, chunkKey, sealed)]));
  }
  return new Blob(parts, { type });
};
