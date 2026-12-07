/// <reference types="node" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, type TestContext } from "node:test";
import {
  createEncryptor,
  createRecoveryKey,
  decryptBlob,
  decryptName,
  decryptPath,
  driveKeyFromRecoveryKey,
  encryptBlob,
  encryptedSize,
  encryptName,
  encryptPath,
  formatRecoveryKey,
  importDriveKey,
  makeKeyCheck,
  nameError,
  parseRecoveryKey,
  verifyKeyCheck,
} from "./crypto.ts";

type FileVector = {
  objectKey: string;
  saltHex: string;
  plaintextSize: number;
  plaintextSha256: string;
  encryptedSize: number;
  encryptedSha256: string;
  encryptedHex?: string;
};

const vectors: {
  masterKeyHex: string;
  recoveryKey: string;
  keyCheck: { nonceHex: string; value: string };
  wrongMasterKeyHex: string;
  files: FileVector[];
  names: { plain: string; encrypted: string }[];
  paths: { plain: string; encrypted: string }[];
} = JSON.parse(readFileSync(new URL("./e2e-vectors.json", import.meta.url), "utf8"));

const fromHex = (hex: string) => new Uint8Array(Buffer.from(hex, "hex"));
const sha256 = async (data: Blob) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", await data.arrayBuffer())).toString("hex");
const pattern = (size: number) => Uint8Array.from({ length: size }, (_, index) => index % 251);

const masterKey = fromHex(vectors.masterKeyHex);
const key = await importDriveKey(fromHex(vectors.masterKeyHex));
const wrongKey = await importDriveKey(fromHex(vectors.wrongMasterKeyHex));

const withRandomBytes = (t: TestContext, bytes: Uint8Array) =>
  t.mock.method(crypto, "getRandomValues", <T extends ArrayBufferView>(target: T) => {
    new Uint8Array(target.buffer, target.byteOffset, target.byteLength).set(bytes);
    return target;
  });

const encryptVector = (t: TestContext, file: FileVector) => {
  withRandomBytes(t, fromHex(file.saltHex));
  return encryptBlob(key, file.objectKey, new Blob([pattern(file.plaintextSize)]));
};

describe("recovery key", () => {
  it("formats and parses the vector master key", async () => {
    assert.equal(formatRecoveryKey(masterKey), vectors.recoveryKey);
    assert.deepEqual(parseRecoveryKey(vectors.recoveryKey), masterKey);
    assert.deepEqual(
      parseRecoveryKey(` ${vectors.recoveryKey.toLowerCase().replace(/-/g, " ")} `),
      masterKey,
    );
    assert.equal(parseRecoveryKey(vectors.recoveryKey.slice(0, -1)), null);
    assert.equal(parseRecoveryKey(`${vectors.recoveryKey}A`), null);
    const fromText = await driveKeyFromRecoveryKey(vectors.recoveryKey);
    assert.ok(fromText);
    assert.equal(await verifyKeyCheck(fromText, vectors.keyCheck.value), true);
  });

  it("round trips a new recovery key", async () => {
    const recoveryKey = createRecoveryKey();
    assert.match(recoveryKey, /^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
    assert.equal(formatRecoveryKey(parseRecoveryKey(recoveryKey)!), recoveryKey);
    const newKey = await driveKeyFromRecoveryKey(recoveryKey);
    assert.ok(newKey);
    assert.equal(await verifyKeyCheck(newKey, await makeKeyCheck(newKey)), true);
    assert.equal(await verifyKeyCheck(key, await makeKeyCheck(newKey)), false);
  });
});

describe("key check", () => {
  it("verifies with the right key and rejects the wrong one", async () => {
    assert.equal(await verifyKeyCheck(key, vectors.keyCheck.value), true);
    assert.equal(await verifyKeyCheck(wrongKey, vectors.keyCheck.value), false);
    assert.equal(await verifyKeyCheck(key, "not a check"), false);
  });

  it("matches the vector for its nonce", async (t) => {
    withRandomBytes(t, fromHex(vectors.keyCheck.nonceHex));
    assert.equal(await makeKeyCheck(key), vectors.keyCheck.value);
  });
});

describe("names and paths", () => {
  it("encrypts and decrypts every name vector", async () => {
    for (const { plain, encrypted } of vectors.names) {
      assert.equal(await encryptName(key, plain), encrypted);
      assert.equal(await decryptName(key, encrypted), plain);
      assert.equal(await decryptName(key, plain), plain);
      assert.equal(await decryptName(wrongKey, encrypted), encrypted);
      assert.ok(!encrypted.startsWith(".") && !encrypted.includes("/"));
    }
  });

  it("encrypts and decrypts every path vector", async () => {
    for (const { plain, encrypted } of vectors.paths) {
      assert.equal(await encryptPath(key, plain), encrypted);
      assert.equal(await decryptPath(key, encrypted), plain);
    }
  });

  it("keeps legacy segments in a mixed path", async () => {
    const encrypted = await encryptName(key, "IMG_0001.jpg");
    assert.equal(await decryptPath(key, `Old folder/${encrypted}`), "Old folder/IMG_0001.jpg");
  });

  it("rejects names the server can no longer check", async () => {
    await encryptName(key, "é".repeat(81) + "a");
    await assert.rejects(encryptName(key, "é".repeat(82)), /too long/);
    for (const name of ["", "   ", "a/b", "/", ".", ".."]) {
      assert.ok(nameError(name), name);
      await assert.rejects(encryptName(key, name));
    }
    for (const name of [".env", "...", " a ", "a.b"]) assert.equal(nameError(name), null);
  });
});

describe("blobs", () => {
  for (const file of vectors.files) {
    it(`matches ${file.objectKey} at ${file.plaintextSize} bytes`, async (t) => {
      const encrypted = await encryptVector(t, file);
      assert.equal(encrypted.size, file.encryptedSize);
      assert.equal(encryptedSize(file.plaintextSize), file.encryptedSize);
      assert.equal(await sha256(encrypted), file.encryptedSha256);
      if (file.encryptedHex) {
        assert.equal(Buffer.from(await encrypted.arrayBuffer()).toString("hex"), file.encryptedHex);
      }

      const fromBlob = await decryptBlob(key, file.objectKey, encrypted, "image/webp");
      assert.equal(fromBlob.size, file.plaintextSize);
      assert.equal(fromBlob.type, "image/webp");
      assert.equal(await sha256(fromBlob), file.plaintextSha256);
      const fromBuffer = await decryptBlob(key, file.objectKey, await encrypted.arrayBuffer());
      assert.equal(await sha256(fromBuffer), file.plaintextSha256);
    });
  }

  for (const file of vectors.files) {
    it(`slices ${file.objectKey} into parts that join to the vector blob`, async (t) => {
      withRandomBytes(t, fromHex(file.saltHex));
      const plaintext = new Blob([pattern(file.plaintextSize)]);
      const encryptor = await createEncryptor(key, file.objectKey, plaintext);
      assert.equal(encryptor.size, file.encryptedSize);
      const tinyParts = file.encryptedSize < 1000 ? [5, 36, 37] : [];
      for (const partSize of [...tinyParts, 100_003, 777_777, 1_048_592, encryptor.size]) {
        const parts: Blob[] = [];
        for (let start = 0; start < encryptor.size; start += partSize) {
          parts.push(await encryptor.slice(start, Math.min(start + partSize, encryptor.size)));
        }
        assert.equal(await sha256(new Blob(parts)), file.encryptedSha256, `part size ${partSize}`);
      }
    });
  }

  it("re-creates a part with the same bytes for the same salt", async (t) => {
    const file = vectors.files.find((vector) => vector.plaintextSize > 1048576)!;
    withRandomBytes(t, fromHex(file.saltHex));
    const plaintext = new Blob([pattern(file.plaintextSize)]);
    const encryptor = await createEncryptor(key, file.objectKey, plaintext);
    const again = await createEncryptor(key, file.objectKey, plaintext);
    const first = await sha256(await encryptor.slice(1_000_000, 1_100_000));
    assert.equal(await sha256(await encryptor.slice(1_000_000, 1_100_000)), first);
    assert.equal(await sha256(await again.slice(1_000_000, 1_100_000)), first);
  });

  it("seals a chunk split across parts once, even when the file changes under it", async () => {
    const size = 3 * 1048576 + 5;
    const readsByOffset = new Map<number, number>();
    let edits = 0;
    const changingFile = {
      size,
      slice: (start: number, end: number) => ({
        arrayBuffer: async () => {
          readsByOffset.set(start, (readsByOffset.get(start) ?? 0) + 1);
          return new Uint8Array(Math.min(end, size) - start).fill(++edits).buffer;
        },
      }),
    } as unknown as Blob;
    const encryptor = await createEncryptor(key, "changing", changingFile);
    const starts = Array.from(
      { length: Math.ceil(encryptor.size / 777_777) },
      (_, i) => i * 777_777,
    );
    const parts = await Promise.all(
      starts.map((start) => encryptor.slice(start, Math.min(start + 777_777, encryptor.size))),
    );
    await decryptBlob(key, "changing", new Blob(parts));
    assert.deepEqual([...readsByOffset.values()], [1, 1, 1, 1]);
  });

  it("stops encrypting when the upload is cancelled", async () => {
    await assert.rejects(
      encryptBlob(key, "cancelled", new Blob([pattern(10)]), AbortSignal.abort()),
      { name: "AbortError" },
    );
  });

  it("rejects tampered, truncated, extended and moved blobs", async (t) => {
    const file = vectors.files.find((vector) => vector.plaintextSize > 1048576)!;
    const bytes = new Uint8Array(await (await encryptVector(t, file)).arrayBuffer());
    const flipped = bytes.slice();
    flipped[100] ^= 1;
    const flippedSalt = bytes.slice();
    flippedSalt[10] ^= 1;
    const broken = [
      flipped,
      flippedSalt,
      bytes.slice(0, -1),
      bytes.slice(0, 36 + 1048592),
      new Uint8Array([...bytes, 0]),
      bytes.slice(0, 40),
    ];
    for (const blob of broken) {
      await assert.rejects(decryptBlob(key, file.objectKey, blob.buffer));
    }
    await assert.rejects(decryptBlob(key, `thumb/${file.objectKey}`, bytes.buffer));
    await assert.rejects(decryptBlob(wrongKey, file.objectKey, bytes.buffer));
  });
});
