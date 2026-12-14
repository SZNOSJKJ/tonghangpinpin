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

export default async function HomePage() {
  const user = await getSessionUser();

  if (user) {
    if (user.role === "ADMIN") redirect("/admin");
    if (user.role === "CS") redirect("/cs");
    redirect("/shipments");
  }

  return (
    <div>
      <section className="border-b">
        <div className="container grid items-center gap-10 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div>
            <p className="eyebrow">跨境物流 · 同渠道拼单</p>
            <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              同一个渠道，
              <br className="hidden sm:block" />
              拼一票更省
            </h1>
            <p className="mt-5 max-w-xl text-muted-foreground">
              发布货件、匹配同线路卖家、双方确认即成单。合并计费重降低运费，平台只收 30% 节约额作为服务费。
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link href="/register">免费注册卖家</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/login">登录</Link>
              </Button>
            </div>
            <p className="hint mt-3">企业实名审核通过后即可发布货件与发起拼单</p>
          </div>

          <div className="rounded-2xl border bg-card p-6 shadow-card">
            <p className="text-sm font-medium">计费与分成规则</p>
            <dl className="mt-4 divide-y">
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-sm text-muted-foreground">计费重</dt>
                <dd className="text-right text-sm font-medium">MAX(Σ实重, Σ体积重)</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-sm text-muted-foreground">平台服务费</dt>
                <dd className="text-right text-sm font-medium">节约额的 30%</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-sm text-muted-foreground">双方分成</dt>
                <dd className="text-right text-sm font-medium">各得节约额的 35%</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-sm text-muted-foreground">标准节点</dt>
                <dd className="text-right text-sm font-medium">7 个全程节点</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section className="container py-16">
        <p className="eyebrow">为什么拼</p>
        <h2 className="section-title mt-2">把同一条渠道的货合到一起</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => (
            <div
              key={feature.title}
              className="card-lift rounded-xl border bg-card p-6 shadow-card"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {index + 1}
              </span>
              <h3 className="mt-4 text-base font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y bg-secondary/40">
        <div className="container py-16">
          <p className="eyebrow">怎么用</p>
          <h2 className="section-title mt-2">三步完成一票拼单</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="rounded-xl border bg-card p-6 shadow-card">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-primary">0{index + 1}</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
                <h3 className="mt-3 text-base font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer>
        <div className="container flex flex-wrap items-center justify-between gap-3 py-8 text-xs text-muted-foreground">
          <p>
            © {new Date().getFullYear()} {brand.name}
          </p>
          <div className="flex gap-5">
            <Link href="/terms" className="hover:text-foreground">
              用户服务协议
            </Link>
            <Link href="/privacy" className="hover:text-foreground">
              隐私政策
            </Link>
            <Link href="/help/sensitive" className="hover:text-foreground">
              禁运与敏感货
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
