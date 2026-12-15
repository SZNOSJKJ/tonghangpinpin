/**
 * 品牌与站点配置：新系统换品牌时只需改这里（或用 NEXT_PUBLIC_BRAND_* 环境变量覆盖），
 * 不需要改动通用业务模块。
 */
export const brand = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "同行拼PIN",
  shortName: process.env.NEXT_PUBLIC_BRAND_SHORT_NAME ?? "同行拼PIN",
  domain: process.env.NEXT_PUBLIC_BRAND_DOMAIN ?? "tonghangpin.com",
  logoFull: process.env.NEXT_PUBLIC_BRAND_LOGO_FULL ?? "/brand/logo-mark.png",
  description:
    process.env.NEXT_PUBLIC_BRAND_DESCRIPTION ??
    "跨境物流拼单平台：同渠道同目的国同起运城市拼单，按合并计费重节约运费。",
} as const;
