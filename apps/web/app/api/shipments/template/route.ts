import { NextResponse } from "next/server";
import { handle } from "@core/api";
import { requireRole } from "@core/auth";

const HEADERS = [
  "代理",
  "渠道",
  "货代收货城市",
  "目的地港口",
  "目的地仓库代码",
  "目的地城市",
  "品名",
  "件数",
  "实重(kg)",
  "体积重(kg)",
  "原发货成本",
  "申报货值",
  "离截单时间(天)",
];

const EXAMPLE = [
  "飞瑞国际物流有限公司",
  "空运特快-美国",
  "义乌",
  "洛杉矶",
  "SZ-WH01",
  "Los Angeles",
  "普通货物",
  "10",
  "120.5",
  "150",
  "8000",
  "30000",
  "7",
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
