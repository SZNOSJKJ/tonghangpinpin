import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@core/auth";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";

const features = [
  {
    title: "同渠道拼单",
    body: "仅允许同货代渠道、同目的国、同起运城市拼单，合并计费重后按 MAX(Σ实重, Σ体积重) 计费。",
  },
  {
    title: "节约透明",
    body: "节约额 = 计费重节约 × 渠道单价，平台服务费固定 30%，剩余 70% 由双方各得一半。",
  },
  {
    title: "拼成立即投保",
    body: "拼单成立即自动生成保单，覆盖全程运输，保单原件支持在线下载。",
  },
  {
    title: "全程轨迹",
    body: "货代节点归一为 7 个标准节点，乱序事件不覆盖最新状态，到港自动解锁提货。",
  },
];

const steps = [
  { title: "发布货件", body: "填写渠道、目的国与重量体积，系统校验是否满足拼单条件。" },
  { title: "匹配同线路", body: "自动列出可拼货件，双方节约金额一目了然，先确认先成单。" },
  { title: "双方确认成单", body: "两端确认后合并出运、生成保单与账单，全程可在工作台跟踪。" },
];

const rules = [
  { label: "计费重", value: "MAX(Σ实重, Σ体积重)" },
  { label: "平台服务费", value: "节约额的 30%" },
  { label: "双方分成", value: "各得节约额的 35%" },
  { label: "标准节点", value: "7 个全程节点" },
];

export default async function HomePage() {
  const user = await getSessionUser();

  if (user) {
    if (user.role === "ADMIN") redirect("/admin");
    if (user.role === "CS") redirect("/cs");
    redirect("/shipments");
  }

  return (
    <div>
      <section className="gradient-brand relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(680px_320px_at_82%_18%,rgba(255,255,255,0.28),transparent_72%),radial-gradient(520px_280px_at_8%_96%,rgba(255,255,255,0.16),transparent_70%)]"
        />
        <div className="container relative grid items-center gap-14 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">跨境物流 · 同渠道拼单</p>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.14] tracking-[-0.03em] text-white sm:text-5xl lg:text-[3.35rem]">
              同一个渠道，
              <br className="hidden sm:block" />
              拼一票更省
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-white/70 sm:text-[17px]">
              发布货件、匹配同线路卖家、双方确认即成单。合并计费重降低运费，平台只收 30% 节约额作为服务费。
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Button size="lg" className="bg-white text-primary-deep shadow-lg shadow-black/20 hover:bg-white/90" asChild>
                <Link href="/register">免费注册卖家</Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-white/25 bg-white/5 text-white hover:border-white/40 hover:bg-white/10 hover:text-white"
                asChild
              >
                <Link href="/login">登录</Link>
              </Button>
            </div>
            <p className="mt-4 text-xs text-white/50">企业实名审核通过后即可发布货件与发起拼单</p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-7 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.55)] backdrop-blur-md">
            <p className="text-sm font-medium text-white">计费与分成规则</p>
            <dl className="mt-5 divide-y divide-white/10">
              {rules.map((rule) => (
                <div key={rule.label} className="flex items-baseline justify-between gap-4 py-3.5">
                  <dt className="text-sm text-white/55">{rule.label}</dt>
                  <dd className="text-right text-sm font-medium text-white">{rule.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-white/45">
              所有金额均按你填报的原发货成本结算，平台不参与货代报价，只按节约额收取服务费。
            </p>
          </div>
        </div>
      </section>

      <section className="border-b bg-card">
        <div className="container py-20">
          <p className="eyebrow">为什么拼</p>
          <h2 className="section-title mt-3">把同一条渠道的货合到一起</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature, index) => (
              <div key={feature.title} className="card-lift rounded-xl border border-border/70 bg-card p-7 shadow-card">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <h3 className="mt-5 text-[15px] font-semibold">{feature.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-secondary/50">
        <div className="container py-20">
          <p className="eyebrow">怎么用</p>
          <h2 className="section-title mt-3">三步完成一票拼单</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-border/70 bg-card p-7 shadow-card">
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="text-[15px] font-semibold tracking-tight text-primary">0{index + 1}</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
                <h3 className="mt-4 text-[15px] font-semibold">{step.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container py-16">
        <div className="gradient-brand relative overflow-hidden rounded-2xl px-8 py-12 sm:px-12 sm:py-14">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(520px_220px_at_88%_10%,rgba(255,255,255,0.26),transparent_70%)]"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-8">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-white sm:text-[28px]">
                今天发布的货件，今天就能找到拼单方
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/65">
                同渠道、同目的国、同起运城市自动匹配，节约金额实时可见，双方确认即成单。
              </p>
            </div>
            <Button size="lg" className="bg-white text-primary-deep shadow-lg shadow-black/20 hover:bg-white/90" asChild>
              <Link href="/register">立即免费注册</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-border/70 bg-card">
        <div className="container flex flex-wrap items-center justify-between gap-4 py-10 text-xs text-muted-foreground">
          <p>
            © {new Date().getFullYear()} {brand.name}
          </p>
          <div className="flex gap-6">
            <Link href="/terms" className="transition-colors hover:text-foreground">
              用户服务协议
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              隐私政策
            </Link>
            <Link href="/help/sensitive" className="transition-colors hover:text-foreground">
              禁运与敏感货
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
