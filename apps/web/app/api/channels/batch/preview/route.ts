import * as XLSX from "xlsx";
import { handle, ok, ApiError } from "@core/api";
import { requireRole } from "@core/auth";

const ALLOWED_EXT = [".csv", ".txt", ".tsv", ".xlsx", ".xls"];
const MAX_SIZE = 5 * 1024 * 1024;

function toText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export const POST = handle(async (req) => {
  await requireRole(["SELLER", "ADMIN"]);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    throw new ApiError(400, "FILE_REQUIRED", "请选择要上传的表格文件");
  }
  if (file.size > MAX_SIZE) {
    throw new ApiError(413, "FILE_TOO_LARGE", "文件不能超过 5MB");
  }
  const ext = (file.name.match(/\.[^.]+$/) ?? [""])[0].toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) {
    throw new ApiError(422, "UNSUPPORTED_FILE", "支持 CSV / TXT / TSV / XLSX / XLS");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let cells: string[][];
  if ([".xlsx", ".xls"].includes(ext)) {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new ApiError(422, "EMPTY_SHEET", "表格内容为空");
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false });
    cells = rows.map((row) => row.map(toText));
  } else {
    cells = buffer
      .toString("utf8")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(/\t|;|，|,/).map((item) => item.trim()));
  }
  if (cells.length === 0) throw new ApiError(422, "EMPTY_SHEET", "表格内容为空");

  const start = cells[0]?.[0] === "货代" ? 1 : 0;
  const rows = cells.slice(start).map((row, index) => {
    const [forwarder = "", country = "", channel = "", divisor = "", receivingCity = "", destinationPort = ""] = row;
    return {
      rowNo: index + 1,
      forwarder,
      country,
      channel,
      divisor: divisor || "6000",
      receivingCity,
      destinationPort,
    };
  });
  if (rows.length === 0) throw new ApiError(422, "EMPTY_ROWS", "表格里没有可导入的数据行");

  return ok({ rows });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
