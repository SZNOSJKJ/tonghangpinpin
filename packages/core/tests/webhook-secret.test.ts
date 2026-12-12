import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@core/api";
import { resolveWebhookSecret } from "@core/webhook-secret";

const originalNodeEnv = process.env.NODE_ENV;
const env = process.env as Record<string, string | undefined>;

function setNodeEnv(value: string | undefined) {
  if (value === undefined) delete env.NODE_ENV;
  else env.NODE_ENV = value;
}

/** 返回抛出的 ApiError 状态码，未抛出则返回 null */
function statusOf(fn: () => string): number | null {
  try {
    fn();
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return (error as ApiError).status;
  }
}

beforeEach(() => {
  delete env.INSURER_WEBHOOK_SECRET;
  delete env.PAYMENT_WEBHOOK_SECRET;
  setNodeEnv("development");
});

afterEach(() => {
  delete env.INSURER_WEBHOOK_SECRET;
  delete env.PAYMENT_WEBHOOK_SECRET;
  if (originalNodeEnv === undefined) delete env.NODE_ENV;
  else env.NODE_ENV = originalNodeEnv;
});

describe("resolveWebhookSecret", () => {
  it("配置真实密钥后直接使用", () => {
    env.INSURER_WEBHOOK_SECRET = "real-secret";
    expect(resolveWebhookSecret("INSURER_WEBHOOK_SECRET", "insurer-demo-secret")).toBe("real-secret");
  });

  it("生产环境未配置密钥时拒绝", () => {
    setNodeEnv("production");
    expect(statusOf(() => resolveWebhookSecret("INSURER_WEBHOOK_SECRET", "insurer-demo-secret"))).toBe(500);
    expect(statusOf(() => resolveWebhookSecret("PAYMENT_WEBHOOK_SECRET", "payment-demo-secret"))).toBe(500);
  });

  it("生产环境仍为演示值时拒绝", () => {
    setNodeEnv("production");
    env.INSURER_WEBHOOK_SECRET = "insurer-demo-secret";
    expect(statusOf(() => resolveWebhookSecret("INSURER_WEBHOOK_SECRET", "insurer-demo-secret"))).toBe(500);
  });

  it("非生产环境未配置时回退演示值", () => {
    expect(resolveWebhookSecret("INSURER_WEBHOOK_SECRET", "insurer-demo-secret")).toBe("insurer-demo-secret");
    expect(resolveWebhookSecret("PAYMENT_WEBHOOK_SECRET", "payment-demo-secret")).toBe("payment-demo-secret");
  });

  it("非生产环境配置真实值优先使用", () => {
    env.PAYMENT_WEBHOOK_SECRET = "real";
    expect(resolveWebhookSecret("PAYMENT_WEBHOOK_SECRET", "payment-demo-secret")).toBe("real");
  });
});
