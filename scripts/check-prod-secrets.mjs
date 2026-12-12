#!/usr/bin/env node
/**
 * 生产环境密钥配置检查（只读审计，不修改任何文件）。
 *
 * 用法：
 *   node scripts/check-prod-secrets.mjs [envFile]            # 审计指定 .env（默认 .env），并叠加当前 process.env
 *   node scripts/check-prod-secrets.mjs --suggest            # 生成一组可直接粘贴的强密钥建议值（不写入文件）
 *
 * 退出码：
 *   0 = 无错误（可能有警告）
 *   1 = 存在错误级别问题，应阻断上线
 *   2 = 脚本用法/解析错误
 *
 * 设计要点：
 *   - 校验项全部从「代码实际读取入口」反推，与 packages/core 及 apps/web 的 process.env 读取保持一致；
 *   - .env 解析为纯 KEY=VALUE，不执行 shell 展开（dotenv 不会展开 ${...}，写进去会变成字面错误值）；
 *   - 永不打印明文密钥，仅显示来源与末 4 位掩码。
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

const USE_COLOR = !process.env.NO_COLOR && process.stdout.isTTY;
const c = (code) => (USE_COLOR ? `\x1b[${code}m` : "");
const C = { reset: c(0), dim: c(2), red: c(31), green: c(32), yellow: c(33), cyan: c(36), bold: c(1) };

/** 已知的弱/演示/占位值（命中即判错） */
const WEAK_VALUES = new Set([
  "replace-with-a-long-random-string", // NEXTAUTH_SECRET 占位
  "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=", // CREDENTIAL_ENC_KEY 示例（解码后是 0123456789abcdef...）
  "insurer-demo-secret",
  "payment-demo-secret",
  "tracking-demo-secret",
  "changeme",
  "password",
  "secret",
]);

const DEMO_DB_PASSWORD = "pinyunbao";
const DEMO_DB_USER = "pinyunbao";

/** 极简 dotenv 解析：仅纯 KEY=VALUE，支持首尾引号，不做 shell 展开 */
function parseEnv(text) {
  const map = new Map();
  const warnings = [];
  const errors = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lineNo = i + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith("export ")) {
      warnings.push(`第 ${lineNo} 行含 'export ' 前缀，dotenv 不会执行，已自动忽略前缀`);
    }
    const clean = trimmed.replace(/^export\s+/, "");
    const eq = clean.indexOf("=");
    if (eq === -1) {
      errors.push(`第 ${lineNo} 行缺少 '='：${raw.slice(0, 60)}`);
      continue;
    }
    const key = clean.slice(0, eq).trim();
    if (!/^[A-Z_][A-Z0-9_]*$/.test(key)) {
      errors.push(`第 ${lineNo} 行键名非法：'${key}'（应为大写字母/数字/下划线）`);
      continue;
    }
    let value = clean.slice(eq + 1);
    // 去掉行内注释（仅当不在引号内时）
    const quote = value.match(/^\s*(['"])/)?.[1];
    if (quote) {
      const closeIdx = value.indexOf(quote, 1);
      if (closeIdx === -1) {
        errors.push(`第 ${lineNo} 行引号未闭合：${raw.slice(0, 60)}`);
        continue;
      }
      value = value.slice(1, closeIdx);
    } else {
      value = value.split(/\s+#/)[0].trim();
    }
    if (/\$\{[^}]+\}/.test(value) || /\$[A-Z_][A-Z0-9_]*/.test(value)) {
      errors.push(`第 ${lineNo} 行 '${key}' 含 shell 展开语法（\${...} 或 \$VAR），dotenv 不会展开，将得到字面错误值`);
    }
    if (map.has(key)) warnings.push(`第 ${lineNo} 行 '${key}' 重复定义，后值覆盖前值`);
    map.set(key, value);
  }
  return { map, warnings, errors };
}

function mask(v) {
  if (!v) return "(空)";
  return v.length <= 4 ? "****" : `****${v.slice(-4)}`;
}

function isAllSameChar(v) {
  return /^(.)\1*$/.test(v);
}

function looksWeak(v) {
  if (!v) return "空值";
  if (WEAK_VALUES.has(v)) return "命中已知演示/占位值";
  if (isAllSameChar(v)) return "全部字符相同";
  if (v.length < 16) return `长度仅 ${v.length}（建议 ≥32）`;
  return null;
}

function validBase64(v) {
  return /^[A-Za-z0-9+/]*={0,2}$/.test(v) && v.length % 4 === 0;
}

/** 规则集：key 与代码读取入口一一对应 */
const RULES = [
  {
    key: "DATABASE_URL",
    required: true,
    desc: "PostgreSQL 连接串（packages/core/src/db.ts）",
    check: (v) => {
      if (!v) return { ok: false, sev: "error", detail: "未配置" };
      let u;
      try { u = new URL(v); } catch { return { ok: false, sev: "error", detail: "不是合法 URL" }; }
      if (!/^postgres(ql)?:$/.test(u.protocol)) return { ok: false, sev: "error", detail: `协议应为 postgresql:/postgres:，实际 ${u.protocol}` };
      if (!u.username) return { ok: false, sev: "error", detail: "缺少数据库用户名" };
      if (!u.password) return { ok: false, sev: "error", detail: "缺少数据库密码" };
      if (u.password === DEMO_DB_PASSWORD && u.username === DEMO_DB_USER) {
        return { ok: false, sev: "error", detail: "仍使用示例默认凭据 pinyunbao/pinyunbao" };
      }
      if (["localhost", "127.0.0.1", "::1"].includes(u.hostname)) {
        return { ok: true, sev: "warn", detail: `指向本地主机 ${u.hostname}，生产应使用独立数据库` };
      }
      return { ok: true, detail: `${u.username}@${u.hostname}:${u.port || "5432"}/${u.pathname.replace("/", "")}` };
    },
  },
  {
    key: "NEXTAUTH_SECRET",
    required: true,
    desc: "NextAuth 会话签名密钥（apps/web）",
    check: (v) => {
      const weak = looksWeak(v);
      if (weak) return { ok: false, sev: "error", detail: weak };
      return { ok: true, detail: `长度 ${v.length}` };
    },
  },
  {
    key: "NEXTAUTH_URL",
    required: true,
    desc: "NextAuth 回调地址（apps/web）",
    check: (v, isProd) => {
      if (!v) return { ok: false, sev: "error", detail: "未配置" };
      let u;
      try { u = new URL(v); } catch { return { ok: false, sev: "error", detail: "不是合法 URL" }; }
      if (isProd && u.protocol !== "https:") return { ok: false, sev: "error", detail: `生产环境必须为 https，实际 ${u.protocol}` };
      if (["localhost", "127.0.0.1"].includes(u.hostname)) return { ok: true, sev: "warn", detail: `指向 ${u.hostname}，生产应改为正式域名` };
      return { ok: true, detail: u.origin };
    },
  },
  {
    key: "CREDENTIAL_ENC_KEY",
    required: true,
    desc: "货代凭据 AES-256-GCM 加密密钥（packages/core/src/crypto.ts），须为 32 字节 base64",
    check: (v) => {
      if (!v) return { ok: false, sev: "error", detail: "未配置（缺失会导致凭据加解密抛 CREDENTIAL_ENC_KEY_MISSING）" };
      if (WEAK_VALUES.has(v)) return { ok: false, sev: "error", detail: "命中示例弱密钥（解码后为 0123456789abcdef...）" };
      if (!validBase64(v)) return { ok: false, sev: "error", detail: "不是合法 base64" };
      const len = Buffer.from(v, "base64").length;
      if (len !== 32) return { ok: false, sev: "error", detail: `解码后 ${len} 字节，必须正好 32 字节` };
      return { ok: true, detail: "32 字节 base64 ✓" };
    },
  },
  {
    key: "INSURER_WEBHOOK_SECRET",
    required: true,
    desc: "保险回调验签密钥（apps/web/app/api/webhooks/insurer）",
    check: (v) => {
      const weak = looksWeak(v);
      if (weak) return { ok: false, sev: "error", detail: `${weak}（生产未配置/为 demo 时回调会 fail-closed 返回 500）` };
      return { ok: true, detail: `长度 ${v.length}` };
    },
  },
  {
    key: "PAYMENT_WEBHOOK_SECRET",
    required: true,
    desc: "支付回调验签密钥（apps/web/app/api/payments/[id]/callback）",
    check: (v) => {
      const weak = looksWeak(v);
      if (weak) return { ok: false, sev: "error", detail: `${weak}（生产未配置/为 demo 时回调会 fail-closed 返回 500）` };
      return { ok: true, detail: `长度 ${v.length}` };
    },
  },
  {
    key: "TRACKING_CRON_SECRET",
    required: true,
    desc: "定时任务调用密钥（packages/core/src/cron.ts）",
    check: (v) => {
      const weak = looksWeak(v);
      if (weak) return { ok: false, sev: "error", detail: `${weak}（生产未配置时 cron 会 fail-closed 返回 500）` };
      return { ok: true, detail: `长度 ${v.length}` };
    },
  },
  {
    key: "ALLOW_MOCK_PAYMENT",
    required: false,
    desc: "生产是否允许演示支付按钮（应为 false）",
    check: (v, isProd) => {
      if (v === "true" && isProd) return { ok: false, sev: "error", detail: "生产环境开启了演示支付，存在资金风险" };
      if (v === undefined || v === "" || v === "false") return { ok: true, detail: v ? v : "未配置（默认关闭）" };
      return { ok: true, sev: "warn", detail: `值为 '${v}'，仅 'true' 会开启` };
    },
  },
  {
    key: "UPLOAD_ROOT",
    required: false,
    desc: "上传文件根目录（packages/core/src/storage.ts），默认 ./uploads",
    check: (v) => ({ ok: true, detail: v ? v : "未配置（使用默认 ./uploads）" }),
  },
];

/** 代码读取但 .env.example 未文档化的键（文档一致性提示） */
const CODE_KEYS_MISSING_IN_EXAMPLE = ["TRACKING_CRON_SECRET", "UPLOAD_ROOT", "TESSDATA_PATH", "TESSDATA_CACHE_DIR"];

function suggest() {
  const b64 = (n) => randomBytes(n).toString("base64");
  const hex = (n) => randomBytes(n).toString("hex");
  const lines = [
    "# 以下为建议的强密钥，复制到生产环境变量注入处（切勿提交到仓库）：",
    `NEXTAUTH_SECRET="${hex(32)}"`,
    `CREDENTIAL_ENC_KEY="${b64(32)}"`,
    `INSURER_WEBHOOK_SECRET="${hex(32)}"`,
    `PAYMENT_WEBHOOK_SECRET="${hex(32)}"`,
    `TRACKING_CRON_SECRET="${hex(32)}"`,
    "",
    "# 数据库请替换为真实连接串：",
    '# DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/pinyunbao?schema=public"',
  ];
  console.log(lines.join("\n"));
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--suggest") || args.includes("-s")) {
    suggest();
    process.exit(0);
  }

  const root = process.cwd();
  const envFile = args[0] ? path.resolve(args[0]) : path.join(root, ".env");
  const isProd = (process.env.NODE_ENV ?? "production") !== "development";

  console.log(`${C.bold}生产环境密钥配置检查${C.reset}`);
  console.log(`${C.dim}目标文件: ${envFile}${C.reset}`);
  console.log(`${C.dim}模式: ${isProd ? "production（应用生产校验规则）" : "development"}${C.reset}`);
  console.log("");

  // 1. 解析 .env 文件
  let fileMap = new Map();
  if (existsSync(envFile)) {
    const parsed = parseEnv(readFileSync(envFile, "utf8"));
    fileMap = parsed.map;
    for (const e of parsed.errors) console.log(`${C.red}[解析错误]${C.reset} ${e}`);
    for (const w of parsed.warnings) console.log(`${C.yellow}[解析警告]${C.reset} ${w}`);
    if (parsed.errors.length) {
      console.log(`\n${C.red}.env 存在语法错误，已中止。${C.reset}`);
      process.exit(2);
    }
  } else {
    console.log(`${C.yellow}未找到 ${envFile}，仅检查当前 process.env（外部注入项）。${C.reset}\n`);
  }

  // 2. 合并：process.env（外部注入）优先于 .env 文件
  const merged = new Map(fileMap);
  for (const r of RULES) {
    const injected = process.env[r.key];
    if (injected !== undefined) merged.set(r.key, injected);
  }
  const sourceOf = (key) => (process.env[key] !== undefined ? "process.env" : ".env");

  // 3. 运行规则
  let errorCount = 0;
  let warnCount = 0;
  const rows = [];
  for (const r of RULES) {
    const v = merged.get(r.key);
    const res = r.check(v, isProd);
    const sev = res.sev ?? (res.ok ? "ok" : "error");
    if (!res.ok && sev === "error") errorCount++;
    if (sev === "warn") warnCount++;
    const icon = !res.ok ? `${C.red}✗${C.reset}` : sev === "warn" ? `${C.yellow}!${C.reset}` : `${C.green}✓${C.reset}`;
    const src = r.required || v !== undefined ? `${C.dim}[${sourceOf(r.key)}]${C.reset}` : `${C.dim}[-]${C.reset}`;
    rows.push(`  ${icon} ${r.key.padEnd(24)} ${src} ${res.ok ? C.green : sev === "warn" ? C.yellow : C.red}${res.detail}${C.reset}`);
    if (!r.required && v === undefined) {
      // 可选未配置：不列入主输出，保持简洁
    }
  }
  // 去掉可选未配置的空行影响：上面已全部 push，这里直接打印
  for (const row of rows) console.log(row);

  // 4. 平台线下收款信息完整性（可选，警告级）
  const payee = ["PLATFORM_PAYEE_NAME", "PLATFORM_PAYEE_ACCOUNT", "PLATFORM_PAYEE_BANK"]
    .map((k) => ({ k, v: merged.get(k) }));
  const setCount = payee.filter((p) => p.v).length;
  if (setCount > 0 && setCount < 3) {
    warnCount++;
    console.log(`  ${C.yellow}!${C.reset} PLATFORM_PAYEE_*      ${C.yellow}部分配置（${setCount}/3），线下收款指引可能不完整${C.reset}`);
  } else if (setCount === 0) {
    console.log(`  ${C.dim}  PLATFORM_PAYEE_*      未配置（可选，页面将提示联系客服）${C.reset}`);
  }

  // 5. .env.example 文档一致性（含以注释形式提供的可选项，如 # UPLOAD_ROOT=...）
  const examplePath = path.join(root, ".env.example");
  if (existsSync(examplePath)) {
    const exampleText = readFileSync(examplePath, "utf8");
    const documented = new Set(parseEnv(exampleText).map.keys());
    for (const m of exampleText.matchAll(/^\s*#\s*([A-Z_][A-Z0-9_]*)\s*=/gm)) {
      documented.add(m[1]);
    }
    const missing = CODE_KEYS_MISSING_IN_EXAMPLE.filter((k) => !documented.has(k));
    if (missing.length) {
      warnCount++;
      console.log(`  ${C.yellow}!${C.reset} .env.example 文档缺口  ${C.yellow}代码读取但未在 .env.example 列出：${missing.join(", ")}${C.reset}`);
    }
  }

  // 6. 汇总
  console.log("");
  console.log(`${C.bold}汇总:${C.reset} ${C.green}${RULES.length} 项规则${C.reset}，` +
    `${errorCount ? C.red : C.green}错误 ${errorCount}${C.reset}，` +
    `${warnCount ? C.yellow : C.dim}警告 ${warnCount}${C.reset}`);

  if (errorCount > 0) {
    console.log(`\n${C.red}${C.bold}结论：存在错误级别问题，建议修复后再上线。${C.reset}`);
    console.log(`${C.dim}生成强密钥：node scripts/check-prod-secrets.mjs --suggest${C.reset}`);
    process.exit(1);
  }
  console.log(`\n${C.green}${C.bold}结论：未发现阻断性问题。${C.reset}${warnCount ? `（有 ${warnCount} 条警告请留意）` : ""}`);
  process.exit(0);
}

main();
