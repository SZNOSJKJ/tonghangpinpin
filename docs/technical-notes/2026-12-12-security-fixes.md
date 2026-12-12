# 安全修复变更摘要

> 日期：2026-12-12
> 范围：附件上传内存 DoS、webhook 弱密钥、配套密钥检查脚本与文档补齐（含上一轮延续项：控制流异常处理、health 503）
> 说明：本仓库尚未初始提交（`git status` 全量 untracked），无法用 diff 区分范围；以下清单基于本会话实际操作并逐项核对代码符号，确保可追溯。

## 一、变更文件清单

| # | 文件 | 类型 | 说明 |
|---|------|------|------|
| 1 | `packages/core/src/webhook-secret.ts` | 新增 | fail-closed 密钥解析单一入口 `resolveWebhookSecret()` |
| 2 | `packages/core/tests/webhook-secret.test.ts` | 新增 | 5 例单测，覆盖生产/非生产各分支 |
| 3 | `scripts/check-prod-secrets.mjs` | 新增 | 生产密钥配置只读审计脚本（退出码可接部署门禁） |
| 4 | `apps/web/app/api/conversations/[id]/attachments/route.ts` | 修改 | 附件上传：原始 body 硬字节上限 + 流式写入，替代 `arrayBuffer()` 全量读入 |
| 5 | `apps/web/app/api/webhooks/insurer/route.ts` | 修改 | 去掉 `?? "insurer-demo-secret"` 硬编码回退，改用 `resolveWebhookSecret` |
| 6 | `apps/web/app/api/payments/[id]/callback/route.ts` | 修改 | 去掉 `?? "payment-demo-secret"` 硬编码回退，改用 `resolveWebhookSecret` |
| 7 | `packages/core/src/api.ts` | 修改 | `handle()` 识别 `DynamicServerError` 并原样 re-throw，不再吞成 500（上一轮） |
| 8 | `apps/web/app/api/health/route.ts` | 修改 | DB 不可用时返回 HTTP 503 + `error.code: DATABASE_DOWN`（上一轮） |
| 9 | `.env.example` | 修改 | 补入 `TRACKING_CRON_SECRET` / `UPLOAD_ROOT` / `TESSDATA_PATH` / `TESSDATA_CACHE_DIR` 文档 |

## 二、关键改动

### 1. 附件上传内存 DoS（文件 4）

**根因**：原 POST 用 `req.formData()` + `file.arrayBuffer()` 把整个文件读进内存；`file.size` 只校验客户端声明值（可伪造）；App Router 默认无 body 上限。恶意客户端可声明小 size 传超大 body 撑爆内存。

**修复**（零新增依赖）：
- 新增 `readCappedBody(req, maxBytes)`：在 `req.body`（Node 流）上边读边计数，超过 `MAX_BYTES + 1MB` 立即 `destroy()` 截断并抛 `413 FILE_TOO_LARGE`——在任何解析/入内存前就 bound 住请求体；
- 截断后用 `new Response(raw).formData()` 解析，随后 `writeStreamWithLimit()` 把 `file.stream()` 流式写盘并实时计数，真实字节超 10MB 则中断、删除部分文件、抛 413（双重校验，覆盖 `file.size` 被伪造的场景）；
- 写错误有 `catch` 清理（destroy + unlink），`writer.on("error")` 不泄漏，避免未处理异常崩进程。

**保留行为**：扩展名白名单（415）、空文件（400）、`ChatAttachment` 返回形状、鉴权与会话访问校验均不变。`GET` 下载路径未动。

### 2. webhook 弱密钥 fail-closed（文件 1、5、6）

**根因**：保险回调与支付回调路由用 `process.env.X ?? "demo-secret"` 硬编码弱默认值，生产若未配置 env 会静默用 demo 密钥验签，形同虚设。

**修复**：新增单一入口 [resolveWebhookSecret](../../packages/core/src/webhook-secret.ts)，策略与既有 `cron.ts` 的 `assertCronAuthorized` 对齐：
- 已配置且非 demo 值 → 直接用；
- **生产环境**未配置 / 仍为 demo 值 → 抛 `ApiError(500, "WEBHOOK_SECRET_NOT_CONFIGURED")` 拒绝回调；
- 非生产未配置 → 回退 demo 值，仅用于本地联调。

凭证来源集中到此函数，后续替换为密钥管理服务只需改一处（遵循「凭证来源抽象成单一入口」的经验）。

### 3. 配套：生产密钥检查脚本（文件 3）+ 文档补齐（文件 9）

**`scripts/check-prod-secrets.mjs`**（只读审计，不修改任何文件）：
- 校验项从代码实际 `process.env` 读取入口反推，覆盖 `DATABASE_URL` / `NEXTAUTH_SECRET` / `NEXTAUTH_URL` / `CREDENTIAL_ENC_KEY`（须 32 字节 base64）/ `INSURER_` `PAYMENT_` `TRACKING_CRON_SECRET`（非 demo、≥16 位）/ `ALLOW_MOCK_PAYMENT` 等；
- `.env` 解析为纯 `KEY=VALUE`，检测到 `${...}` shell 展开、未闭合引号会报错中止（dotenv 不会展开 shell 语法，写进去会变成字面错误值）；
- 永不打印明文密钥，只显示来源（`.env` / `process.env`）与长度/掩码；
- 退出码：`0` 无阻断 / `1` 有错误级问题 / `2` 语法错误，可直接接 CI 或部署门禁；
- `--suggest` 生成一组可直接粘贴的强密钥建议值。

**.env.example 补齐**：`TRACKING_CRON_SECRET` 在代码里读取并生产 fail-closed，但原 `.env.example` 漏列；同时补入可选的 `UPLOAD_ROOT` / `TESSDATA_PATH` / `TESSDATA_CACHE_DIR`（注释形式，与现有 `NEXT_PUBLIC_BRAND_*` 可选项风格一致）。脚本的文档一致性检查会扫描 `# KEY=` 注释行，可选项也算已文档化。

### 4. 上一轮延续项（文件 7、8）

- `api.ts`：`handle()` 捕获到 `DynamicServerError`（digest `DYNAMIC_SERVER_USAGE`）时原样 re-throw，不再被吞成 500，消除 `[api] unhandled error Dynamic server usage` 误导日志；
- `health/route.ts`：DB 不可用返回 HTTP 503（而非 200 + degraded），让负载均衡/监控能正确识别不健康。

## 三、验证证据

| 验证项 | 命令 / 方式 | 结果 |
|--------|-------------|------|
| core typecheck | `npm run typecheck`（packages/core） | 通过 |
| web typecheck | `npm run typecheck`（apps/web） | 通过 |
| 单元测试 | `npm test`（packages/core） | **76 passed**（71 原有 + 5 新增 webhook-secret），无回归 |
| 生产构建 | `npm run build`（apps/web） | 成功，全路由编译通过，无 `[api] unhandled error` 日志 |
| 运行时 e2e | 起 `next start -p 3001`，node 脚本覆盖 | **13/13 passed** |
| 检查脚本（失败用例） | 对含 demo 值的 `.env` 运行 | exit 1，正确报 5 错误 1 警告 |
| 检查脚本（通过用例） | 注入强密钥运行 | exit 0；`--suggest` 正常输出 |

**e2e 覆盖项**：正常上传 200 且 `size` 准确、>10MB→413、.exe→415、空文件→400、**20MB 原始 body→413 且服务器随后仍 health 200**（证明大 body 未撑爆内存/未崩溃）、生产态两 webhook 未配置密钥→**500 `WEBHOOK_SECRET_NOT_CONFIGURED`**。

## 四、部署注意事项

1. **必须配置生产密钥**：上线前在环境变量注入非 demo 的 `INSURER_WEBHOOK_SECRET` / `PAYMENT_WEBHOOK_SECRET` / `TRACKING_CRON_SECRET` / `NEXTAUTH_SECRET` / `CREDENTIAL_ENC_KEY`（32 字节 base64）；否则对应回调/cron 会 fail-closed 返回 500。可用 `node scripts/check-prod-secrets.mjs --suggest` 生成强值。
2. **`NEXTAUTH_URL`** 生产须为 `https://正式域名`，否则 OAuth 回调与安全 Cookie 异常。
3. **`ALLOW_MOCK_PAYMENT`** 生产不得为 `"true"`，否则演示支付按钮可用，存在资金风险。
4. **`CREDENTIAL_ENC_KEY`** 生产变更会导致历史加密的货代凭据无法解密，需提前规划迁移；新部署应一次性注入固定强值。
5. 可在部署流水线加一步 `node scripts/check-prod-secrets.mjs`，非零退出即阻断发布。

## 五、变更记录

- 2026-12-12：创建本摘要，覆盖附件 DoS、webhook 弱密钥、密钥检查脚本、`.env.example` 文档补齐，及上一轮的控制流异常 / health 503 修复。
