import { describe, expect, it } from "vitest";
import {
  DarajaConfigError,
  DarajaSandboxAdapter,
  darajaPassword,
  darajaTimestamp,
  type DarajaConfig,
} from "../src/daraja/adapter.js";
import { mapResultCode } from "../src/daraja/result-codes.js";
import { fixture, fixtureHttp } from "./helpers.js";

const SECRET = "s".repeat(40);
const CONFIG: DarajaConfig = {
  consumerKey: "fixture-key",
  consumerSecret: "fixture-secret",
  shortcode: "600100",
  passkey: "fixture-passkey",
  transactionType: "CustomerPayBillOnline",
  callbackBaseUrl: "https://api.example.test",
  callbackSecret: SECRET,
  allowedCallbackIps: ["196.201.214.200"],
  initiatorName: "fixture-initiator",
  securityCredential: "fixture-credential",
};
const NOW = new Date("2026-11-29T17:30:45Z");
const clock = () => NOW;

const prompt = {
  accountReference: "TN0123456789",
  amount: 3000,
  payerMsisdn: "254700000001",
  payee: { reference: "600100" },
  description: "Deposit",
};

function adapter(routes: Record<string, string | string[]>) {
  const http = fixtureHttp({ "/oauth/v1/generate": "oauth-token", ...routes });
  return { http, a: new DarajaSandboxAdapter(CONFIG, http, clock) };
}

describe("Daraja sandbox adapter: set-up", () => {
  it("is sandbox only", () => {
    expect(() => new DarajaSandboxAdapter({ ...CONFIG, baseUrl: "https://api.safaricom.co.ke" }, fixtureHttp({}), clock)).toThrow(
      DarajaConfigError,
    );
    expect(() => new DarajaSandboxAdapter({ ...CONFIG, baseUrl: "http://sandbox.safaricom.co.ke" }, fixtureHttp({}), clock)).toThrow(
      DarajaConfigError,
    );
  });

  it("needs a long callback secret, a source allow-list and https callbacks", () => {
    expect(() => new DarajaSandboxAdapter({ ...CONFIG, callbackSecret: "short" }, fixtureHttp({}), clock)).toThrow(DarajaConfigError);
    expect(() => new DarajaSandboxAdapter({ ...CONFIG, allowedCallbackIps: [] }, fixtureHttp({}), clock)).toThrow(DarajaConfigError);
    expect(() => new DarajaSandboxAdapter({ ...CONFIG, callbackBaseUrl: "http://x" }, fixtureHttp({}), clock)).toThrow(DarajaConfigError);
  });

  it("builds the timestamp in Nairobi time and the password from it", () => {
    expect(darajaTimestamp(NOW)).toBe("20261129203045");
    expect(Buffer.from(darajaPassword("600100", "pk", "20261129203045"), "base64").toString()).toBe("600100pk20261129203045");
  });
});

describe("Daraja sandbox adapter: STK Push", () => {
  it("sends the request Daraja expects and reads the accepted response", async () => {
    const { a, http } = adapter({ "/mpesa/stkpush/v1/processrequest": "stk-push-accepted" });
    const res = await a.startPrompt(prompt);
    expect(res).toEqual({ accepted: true, merchantRequestId: "29115-34620561-1", checkoutRequestId: "ws_CO_29112026203001234567" });
    const tokenCall = http.calls[0]!;
    expect(tokenCall.headers.Authorization).toBe(`Basic ${Buffer.from("fixture-key:fixture-secret").toString("base64")}`);
    const call = http.calls[1]!;
    expect(call.headers.Authorization).toBe("Bearer sandbox-token-fixture");
    expect(call.body).toMatchObject({
      BusinessShortCode: "600100",
      Timestamp: "20261129203045",
      TransactionType: "CustomerPayBillOnline",
      Amount: 3000,
      PartyA: "254700000001",
      PartyB: "600100",
      PhoneNumber: "254700000001",
      CallBackURL: `https://api.example.test/payments/daraja/stk/${SECRET}`,
      AccountReference: "TN0123456789",
      TransactionDesc: "Deposit",
    });
  });

  it("reuses the token until it is near expiry", async () => {
    const { a, http } = adapter({ "/mpesa/stkpush/v1/processrequest": "stk-push-accepted" });
    await a.startPrompt(prompt);
    await a.startPrompt(prompt);
    expect(http.calls.filter((c) => c.url.includes("/oauth/")).length).toBe(1);
  });

  it("reads a refused request", async () => {
    const { a } = adapter({ "/mpesa/stkpush/v1/processrequest": "stk-push-bad-request" });
    expect(await a.startPrompt(prompt)).toEqual({ accepted: false, code: "400.002.02", reason: "provider_error" });
  });

  it("refuses locally, without calling Daraja, a payee these credentials do not own, a bad amount or phone", async () => {
    const { a, http } = adapter({});
    expect((await a.startPrompt({ ...prompt, payee: { reference: "999999" } })).accepted).toBe(false);
    expect((await a.startPrompt({ ...prompt, amount: 10.5 })).accepted).toBe(false);
    expect((await a.startPrompt({ ...prompt, payerMsisdn: "0700000001" })).accepted).toBe(false);
    expect((await a.startPrompt({ ...prompt, accountReference: "TOO-LONG-REFERENCE" })).accepted).toBe(false);
    expect(http.calls.length).toBe(0);
  });
});

describe("Daraja sandbox adapter: callback", () => {
  it("accepts only the secret path from an allowed source", () => {
    const { a } = adapter({});
    const body = fixture("callback-success");
    expect(a.verifyCallback({ path: `/payments/daraja/stk/${SECRET}`, sourceIp: "196.201.214.200", body })).toBe(true);
    expect(a.verifyCallback({ path: `/payments/daraja/stk/${"x".repeat(40)}`, sourceIp: "196.201.214.200", body })).toBe(false);
    expect(a.verifyCallback({ path: `/payments/daraja/stk/${SECRET}`, sourceIp: "10.0.0.9", body })).toBe(false);
    expect(a.verifyCallback({ path: "/payments/daraja/stk/", sourceIp: "196.201.214.200", body })).toBe(false);
  });

  it("reads a paid callback: amount and receipt only, no phone or balance", () => {
    const { a } = adapter({});
    const parsed = a.parseCallback(fixture("callback-success"));
    expect(parsed).toEqual({
      merchantRequestId: "29115-34620561-1",
      checkoutRequestId: "ws_CO_29112026203001234567",
      outcome: { status: "succeeded", resultCode: "0", amount: 3000, receiptCode: "SBX7RT61SV" },
    });
    expect(JSON.stringify(parsed)).not.toContain("254700000001");
  });

  it.each([
    ["callback-cancelled", "1032", "cancelled_by_user"],
    ["callback-insufficient", "1", "insufficient_funds"],
    ["callback-wrong-pin", "2001", "wrong_pin"],
    ["callback-unreachable", "1037", "unreachable"],
    ["callback-expired", "1019", "timed_out"],
    ["callback-in-progress", "1001", "in_progress_elsewhere"],
    ["callback-push-error", "1025", "provider_error"],
  ])("maps %s to a plain reason (D7)", (file, code, reason) => {
    const { a } = adapter({});
    expect(a.parseCallback(fixture(file)).outcome).toEqual({ status: "failed", resultCode: code, reason });
  });

  it("maps an unknown code to a provider error, never to success", () => {
    expect(mapResultCode("4242")).toEqual({ status: "failed", reason: "provider_error" });
    expect(mapResultCode(0)).toEqual({ status: "succeeded" });
  });

  it("refuses a body that is not an STK callback", () => {
    const { a } = adapter({});
    expect(() => a.parseCallback({ hello: "world" })).toThrow();
    expect(() => a.parseCallback(null)).toThrow();
  });
});

describe("Daraja sandbox adapter: status query", () => {
  it("reads still processing as pending", async () => {
    const { a } = adapter({ "/mpesa/stkpushquery/v1/query": "query-pending" });
    expect(await a.queryStatus("ws_CO_29112026203001234567")).toEqual({ status: "pending" });
  });

  it("reads paid (no receipt in a query) and cancelled", async () => {
    const { a, http } = adapter({ "/mpesa/stkpushquery/v1/query": ["query-success", "query-cancelled"] });
    expect(await a.queryStatus("ws_CO_29112026203001234567")).toEqual({ status: "succeeded", resultCode: "0" });
    expect(await a.queryStatus("ws_CO_29112026203001234567")).toEqual({ status: "failed", resultCode: "1032", reason: "cancelled_by_user" });
    expect(http.calls[1]!.body).toMatchObject({ BusinessShortCode: "600100", CheckoutRequestID: "ws_CO_29112026203001234567" });
  });

  it("refuses an answer for a different checkout", async () => {
    const { a } = adapter({ "/mpesa/stkpushquery/v1/query": "query-success" });
    await expect(a.queryStatus("ws_CO_other")).rejects.toThrow();
  });

  it("throws on an error it does not know, so the service keeps waiting", async () => {
    const { a } = adapter({ "/mpesa/stkpushquery/v1/query": "stk-push-bad-request" });
    await expect(a.queryStatus("ws_CO_29112026203001234567")).rejects.toThrow();
  });
});

describe("Daraja sandbox adapter: reversal", () => {
  const refund = {
    refundId: "refund-1",
    amount: 3000,
    originalAmount: 3000,
    originalTransactionRef: "SBX7RT61SV",
    payee: { reference: "600100" },
    remarks: "Refund TN0123456789",
  };

  it("sends a full reversal of the original transaction", async () => {
    const { a, http } = adapter({ "/mpesa/reversal/v1/request": "reversal-accepted" });
    expect(await a.refund(refund)).toEqual({ accepted: true, providerRefundRef: "AG_20261129_20106fe6c2d3a6f8a6b2" });
    expect(http.calls[1]!.body).toMatchObject({
      CommandID: "TransactionReversal",
      TransactionID: "SBX7RT61SV",
      Amount: 3000,
      ReceiverParty: "600100",
      ResultURL: `https://api.example.test/payments/daraja/reversal/${SECRET}`,
      QueueTimeOutURL: `https://api.example.test/payments/daraja/reversal-timeout/${SECRET}`,
    });
  });

  it("does not try a part reversal", async () => {
    const { a, http } = adapter({});
    expect(await a.refund({ ...refund, amount: 1500 })).toEqual({ accepted: false, code: "local.partial", reason: "partial_not_supported" });
    expect(http.calls.length).toBe(0);
  });

  it("reads reversal results", () => {
    const { a } = adapter({});
    expect(a.parseRefundResult(fixture("reversal-result-success"))).toEqual({
      providerRefundRef: "AG_20261129_20106fe6c2d3a6f8a6b2",
      outcome: { status: "confirmed" },
    });
    expect(a.parseRefundResult(fixture("reversal-result-failed")).outcome).toEqual({ status: "failed", code: "R000001" });
    expect(() => a.parseRefundResult({})).toThrow();
  });
});
