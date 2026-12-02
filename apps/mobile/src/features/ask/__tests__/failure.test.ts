import { ApiCallError } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { classify, FAILURE_COPY } from "../model/failure";

describe("why an Ask failed", () => {
  it("no connection is offline, whichever way the platform says it", () => {
    expect(classify(new ApiCallError(0, "network", "x"))).toEqual({ kind: "offline", message: FAILURE_COPY.offline });
    expect(classify(new TypeError("Network request failed")).kind).toBe("offline");
    expect(classify(new TypeError("Failed to fetch")).kind).toBe("offline");
    // A failure that says nothing, while the phone knows it has no internet, is still offline.
    expect(classify(new Error("boom"), true).kind).toBe("offline");
  });

  it("HTTP 429 is the cap state, with how long to wait when the server says", () => {
    expect(classify(new ApiCallError(429, "rate_limited", "x", 20))).toEqual({ kind: "capped", message: "Too many tries. Try again in 20 seconds." });
    expect(classify(new ApiCallError(429, "rate_limited", "x")).message).toBe("Too many tries. Try again in a little while.");
  });

  it("anything else is the error state, never the server's own text", () => {
    expect(classify(new ApiCallError(500, "internal", "select * from places"))).toEqual({ kind: "error", message: FAILURE_COPY.error });
    expect(classify(new ApiCallError(400, "bad_request", "Check the body."))).toEqual({ kind: "error", message: FAILURE_COPY.error });
    expect(classify(new Error("boom"))).toEqual({ kind: "error", message: FAILURE_COPY.error });
    expect(classify("weird")).toEqual({ kind: "error", message: FAILURE_COPY.error });
  });
});
