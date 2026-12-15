import { cn } from "@core/utils";

/**
 * 客服动画形象：对话气泡
 * 造型：米白底 + 品牌棕橙描边的线稿风气泡，右下带指向性小尾巴与挥动的小手。
 * 动效：整体浮动、小手挥动；尊重系统「减少动态效果」设置。
 */
export function SupportMascot({
  size = 40,
  className,
  waving = true,
}: {
  size?: number;
  className?: string;
  waving?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className={cn("shrink-0 select-none", className)}
    >
      <g className="mascot-bob">
        {/* 气泡主体与小尾巴 */}
        <path
          d="M14 13h36a10 10 0 0 1 10 10v16a10 10 0 0 1-10 10H30l-10 8v-8h-6a10 10 0 0 1-10-10V23a10 10 0 0 1 10-10z"
          fill="#F7E8D2"
          stroke="#9E4F1A"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />

        {/* 挥动的小手 */}
        <g className={cn(waving && "mascot-hand")}>
          <circle cx="56" cy="35" r="4.4" fill="#F7E8D2" stroke="#9E4F1A" strokeWidth="2.4" />
          <circle cx="56" cy="35" r="1.6" fill="#9E4F1A" opacity="0.55" />
        </g>
      </g>
    </svg>
  );
}
