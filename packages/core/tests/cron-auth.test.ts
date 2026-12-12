import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@core/api";
import { assertCronAuthorized } from "@core/cron";

const originalSecret = process.env.TRACKING_CRON_SECRET;
const originalNodeEnv = process.env.NODE_ENV;
const env = process.env as Record<string, string | undefined>;

function setNodeEnv(value: string | undefined) {
  if (value === undefined) delete env.NODE_ENV;
  else env.NODE_ENV = value;
}

function request(secret?: string) {
  return new Request(
    "http://localhost/api/cron",
    secret === undefined ? undefined : { headers: { "x-cron-secret": secret } },
  );
}

/** 返回抛出的 ApiError 状态码，未抛出则返回 null */
function statusOf(fn: () => void): number | null {
  try {
    fn();
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return (error as ApiError).status;
  }
}

beforeEach(() => {
  delete process.env.TRACKING_CRON_SECRET;
  setNodeEnv("development");
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.TRACKING_CRON_SECRET;
  else process.env.TRACKING_CRON_SECRET = originalSecret;
  if (originalNodeEnv === undefined) delete env.NODE_ENV;
  else env.NODE_ENV = originalNodeEnv;
});

describe("assertCronAuthorized", () => {
  it("配置密钥后仅接受匹配值", () => {
    process.env.TRACKING_CRON_SECRET = "s3cret";
    expect(statusOf(() => assertCronAuthorized(request("s3cret")))).toBeNull();
    expect(statusOf(() => assertCronAuthorized(request("wrong")))).toBe(401);
    expect(statusOf(() => assertCronAuthorized(request()))).toBe(401);
  });

  it("生产环境未配置密钥时拒绝执行", () => {
    setNodeEnv("production");
    expect(statusOf(() => assertCronAuthorized(request("tracking-demo-secret")))).toBe(500);
    expect(statusOf(() => assertCronAuthorized(request()))).toBe(500);
  });

  it("非生产环境未配置密钥时仅接受演示密钥", () => {
    expect(statusOf(() => assertCronAuthorized(request("tracking-demo-secret")))).toBeNull();
    expect(statusOf(() => assertCronAuthorized(request("other")))).toBe(401);
  });
});
