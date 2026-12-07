/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readBody, TooLargeError } from "./read-body.ts";

const htmlResponse = (body: BodyInit) =>
  new Response(body, { headers: { "content-type": "text/html" } });

const streamOf = (chunkCount: number, chunkSize: number) => {
  let sent = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent === chunkCount) return controller.close();
      sent++;
      controller.enqueue(new Uint8Array(chunkSize));
    },
  });
};

describe("readBody", () => {
  it("types the blob itself, never from the response header", async () => {
    for (const maxBytes of [Infinity, 1024]) {
      const blob = await readBody(
        htmlResponse("<script>alert(1)</script>"),
        "application/octet-stream",
        maxBytes,
      );
      assert.equal(blob.type, "application/octet-stream");
      assert.equal(await blob.text(), "<script>alert(1)</script>");
    }
  });

  it("stops past the cap when the response has no content length", async () => {
    const response = htmlResponse(streamOf(10, 1000));
    assert.equal(response.headers.get("content-length"), null);
    await assert.rejects(readBody(response, "", 9999), TooLargeError);
  });

  it("reads a body that is exactly at the cap", async () => {
    const blob = await readBody(htmlResponse(streamOf(10, 1000)), "", 10_000);
    assert.equal(blob.size, 10_000);
  });
});
