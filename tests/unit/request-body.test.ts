import { describe, expect, it } from "vitest";
import { readTextUpTo } from "@/lib/request-body";

const request = (body: BodyInit, headers?: HeadersInit) =>
  new Request("http://localhost/", { method: "POST", body, headers, duplex: "half" } as RequestInit);

describe("readTextUpTo", () => {
  it("reads a body within the limit, counting bytes", async () => {
    expect(await readTextUpTo(request("née"), 4)).toBe("née");
    expect(await readTextUpTo(request("née"), 3)).toBeNull();
  });

  it("stops reading an endless body at the limit", async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(new Uint8Array(1_000));
      },
    });
    expect(await readTextUpTo(request(endless), 10_000)).toBeNull();
    expect(sent).toBeLessThan(20);
  });

  it("trusts a declared length that is already too large", async () => {
    expect(await readTextUpTo(request("x", { "content-length": "99" }), 10)).toBeNull();
  });
});
