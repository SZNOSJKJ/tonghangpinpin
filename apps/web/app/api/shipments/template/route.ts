import { NextResponse } from "next/server";
import { handle } from "@core/api";
import { requireRole } from "@core/auth";

const HEADERS = [
  "起运城市",
  "货代渠道",
  "目的地仓库代码",
  "目的港",
  "品名",
  "件数",
  "长(cm)",
  "宽(cm)",
  "高(cm)",
  "毛重(kg)",
  "原运费",
  "申报货值",
  "计划发运日期",
  "最晚派送日期",
];

const EXAMPLE = [
  "深圳市",
  "空运特快-美国",
  "SZ-WH01",
  "洛杉矶",
  "普通货物",
  "10",
  "60",
  "40",
  "30",
  "120.5",
  "8000",
  "30000",
  "2026-12-20",
  "2026-12-31",
];

/** 货件上传模板：表头覆盖识别器支持的全部字段，示例行可直接替换 */
export const GET = handle(async () => {
  await requireRole(["SELLER"]);

  // BOM 保证 Excel 直接打开不乱码
  const csv = `\uFEFF${HEADERS.join(",")}\r\n${EXAMPLE.join(",")}\r\n`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="shipment-upload-template.csv"',
      "Cache-Control": "private, no-store",
    },
  });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
