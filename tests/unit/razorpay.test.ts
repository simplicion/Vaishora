import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { paymentProviderName } from "@/server/env";
import { getPaymentProvider } from "@/server/payments/provider";

const hmacHex = (secret: string, data: string) => crypto.createHmac("sha256", secret).update(data).digest("hex");

describe("payment provider selection and Razorpay gateway", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("selects razorpay when keys are set, rejects 180pay, and disables mock in production", () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_123");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "sec_test_456");

    vi.stubEnv("PAYMENT_PROVIDER", "razorpay");
    expect(paymentProviderName()).toBe("razorpay");

    // Unset PAYMENT_PROVIDER defaults to razorpay when credentials exist
    vi.stubEnv("PAYMENT_PROVIDER", undefined as unknown as string);
    delete process.env.PAYMENT_PROVIDER;
    expect(paymentProviderName()).toBe("razorpay");

    // Explicit empty string or legacy 180pay does not enable payments
    vi.stubEnv("PAYMENT_PROVIDER", "");
    expect(paymentProviderName()).toBe("none");
    vi.stubEnv("PAYMENT_PROVIDER", "180pay");
    expect(paymentProviderName()).toBe("none");

    // Mock works in dev/test, never in production
    vi.stubEnv("PAYMENT_PROVIDER", "mock");
    expect(paymentProviderName()).toBe("mock");
    vi.stubEnv("NODE_ENV", "production");
    expect(paymentProviderName()).toBe("none");

    // Missing secret disables razorpay
    vi.stubEnv("PAYMENT_PROVIDER", "razorpay");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "");
    expect(paymentProviderName()).toBe("none");
  });

  it("verifies Razorpay checkout and webhook HMAC-SHA256 signatures", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "razorpay");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_key");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "rzp_test_secret");
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "whsec_razorpay_test");

    const provider = getPaymentProvider();
    expect(provider?.name).toBe("razorpay");
    expect(provider?.keyId).toBe("rzp_test_key");

    const orderId = "order_ABC123";
    const paymentId = "pay_XYZ789";
    const goodCheckoutSig = hmacHex("rzp_test_secret", `${orderId}|${paymentId}`);
    expect(provider!.verifyCheckoutSignature(orderId, paymentId, goodCheckoutSig)).toBe(true);
    expect(provider!.verifyCheckoutSignature(orderId, paymentId, "deadbeef")).toBe(false);
    expect(provider!.verifyCheckoutSignature("order_OTHER", paymentId, goodCheckoutSig)).toBe(false);

    const rawBody = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: paymentId, order_id: orderId } } } });
    const goodWebhookSig = hmacHex("whsec_razorpay_test", rawBody);
    expect(provider!.verifyWebhook(rawBody, goodWebhookSig)).toBe(true);
    expect(provider!.verifyWebhook(rawBody + " ", goodWebhookSig)).toBe(false);
    expect(provider!.verifyWebhook(rawBody, "")).toBe(false);

    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "");
    expect(getPaymentProvider()!.verifyWebhook(rawBody, goodWebhookSig)).toBe(false);
  });

  it("calls Razorpay Orders, Payments, Capture and Refunds APIs with Basic auth", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "razorpay");
    vi.stubEnv("RAZORPAY_KEY_ID", " rzp_test_key ");
    vi.stubEnv("RAZORPAY_KEY_SECRET", " rzp_test_secret ");

    const calls: Array<{ url: string; method?: string; auth?: string; body?: string }> = [];
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string> | undefined;
      calls.push({ url: String(url), method: init?.method, auth: headers?.Authorization, body: init?.body as string | undefined });
      if (String(url).endsWith("/orders")) return new Response(JSON.stringify({ id: "order_rzp_1" }), { status: 200 });
      if (String(url).endsWith("/capture")) return new Response(JSON.stringify({ id: "pay_1", order_id: "order_rzp_1", amount: 30000, currency: "INR", status: "captured" }), { status: 200 });
      if (String(url).endsWith("/refund")) return new Response(JSON.stringify({ id: "rfnd_1", status: "processed" }), { status: 200 });
      return new Response(JSON.stringify({ id: "pay_1", order_id: "order_rzp_1", amount: 30000, currency: "INR", status: "authorized" }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const provider = getPaymentProvider()!;
    const expectedAuth = "Basic " + Buffer.from("rzp_test_key:rzp_test_secret").toString("base64");

    const order = await provider.createOrder(30000, "VSH-TEST01", { booking_code: "VSH-TEST01" });
    expect(order.id).toBe("order_rzp_1");
    expect(calls[0]).toMatchObject({ url: "https://api.razorpay.com/v1/orders", method: "POST", auth: expectedAuth });
    expect(JSON.parse(calls[0].body!)).toEqual({ amount: 30000, currency: "INR", receipt: "VSH-TEST01", notes: { booking_code: "VSH-TEST01" } });

    const fetched = await provider.fetchPayment("pay_1");
    expect(fetched.status).toBe("authorized");
    expect(calls[1].url).toBe("https://api.razorpay.com/v1/payments/pay_1");

    const captured = await provider.capture("pay_1", 30000);
    expect(captured.status).toBe("captured");
    expect(calls[2].url).toBe("https://api.razorpay.com/v1/payments/pay_1/capture");

    const refund = await provider.refund("pay_1", 15000, { booking_id: "b1" });
    expect(refund).toMatchObject({ id: "rfnd_1", status: "processed" });
    expect(calls[3].url).toBe("https://api.razorpay.com/v1/payments/pay_1/refund");
  });
});
