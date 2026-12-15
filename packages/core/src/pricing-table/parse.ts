import { readFile } from "node:fs/promises";
import path from "node:path";
import * as XLSX from "xlsx";

export class PriceListParseError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "PriceListParseError";
  }
}

// 直接从文件里抽取纯文本，供文件识别（货件信息、价格表留档）使用
export async function extractTextFromFile(filePath: string, originalName: string): Promise<string> {
  const ext = path.extname(originalName || filePath).toLowerCase();
  if ([".txt", ".md", ".csv"].includes(ext)) {
    const text = await readFile(filePath, "utf8");
    return text.replace(/^\uFEFF/, "");
  }
  if ([".xlsx", ".xls"].includes(ext)) {
    const workbook = XLSX.readFile(filePath);
    const sheets = workbook.SheetNames.slice(0, 3);
    return sheets
      .map((sheet) => {
        const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[sheet]);
        return `## sheet: ${sheet}\n${csv}`;
      })
      .join("\n");
  }
  if (ext === ".pdf") {
    throw new PriceListParseError(
      "PDF_TEXT_LAYER_UNSUPPORTED",
      "当前解析器仅支持 TXT / CSV / Excel；PDF 与扫描件请运营手工录入或转存为 CSV 后重传",
    );
  }
  throw new PriceListParseError("UNSUPPORTED_FILE_TYPE", "仅支持 TXT / CSV / XLSX / XLS 价格表");
}
