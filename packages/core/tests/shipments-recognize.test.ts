import { describe, expect, it } from "vitest";
import { parseShipmentFileText, type ShipmentParseContext } from "@core/shipments/parse";

const ctx: ShipmentParseContext = {
  forwarders: [{ id: "fw-1", name: "飞瑞国际物流有限公司" }],
  channels: [
    {
      id: "ch-us",
      name: "美国空派",
      countryId: "us",
      countryName: "美国",
      forwarderId: "fw-1",
      forwarderName: "飞瑞国际物流有限公司",
    },
  ],
  receivingCities: [{ id: "rc-yw", name: "义乌" }],
  destinationCities: [{ id: "dc-la", name: "Los Angeles" }],
  ports: [{ id: "port-lax", countryId: "us", code: "LAX", nameCn: "洛杉矶", nameEn: "Los Angeles" }],
  warehouses: [{ id: "wh-sz01", code: "SZ01", name: "深圳仓" }],
};

describe("parseShipmentFileText（货件文件自动识别）", () => {
  it("识别竖排「标签：值」文本并匹配平台预置数据", () => {
    const text = [
      "货件信息表",
      "品名：棉质家居服",
      "件数：10",
      "实重：120kg",
      "体积重：150kg",
      "原发货成本：3600",
      "申报货值：8000",
      "代理：飞瑞国际物流",
      "货代渠道：美国空派",
      "货代收货城市：义乌",
      "目的地仓库代码：SZ01",
      "目的地港口：洛杉矶",
      "目的地城市：Los Angeles",
      "离截单时间：7",
    ].join("\n");

    const result = parseShipmentFileText(text, ctx);

    expect(result.fields).toEqual({
      productName: "棉质家居服",
      pieces: 10,
      grossWeightKg: 120,
      volumeWeightKg: 150,
      originalFreight: 3600,
      declaredValue: 8000,
      deadlineDays: 7,
    });
    expect(result.matches.forwarder).toEqual({ id: "fw-1", name: "飞瑞国际物流有限公司" });
    expect(result.matches.channel).toEqual({ id: "ch-us", name: "美国空派", countryId: "us" });
    expect(result.matches.receivingCity).toEqual({ id: "rc-yw", name: "义乌" });
    expect(result.matches.destinationCity).toEqual({ id: "dc-la", name: "Los Angeles" });
    expect(result.matches.warehouse).toEqual({ id: "wh-sz01", code: "SZ01" });
    expect(result.matches.port).toEqual({
      id: "port-lax",
      code: "LAX",
      nameCn: "洛杉矶",
      countryId: "us",
    });
    expect(result.missingFields).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("识别表头 + 数据行的表格文件（CSV / Excel 转文本）", () => {
    const text = [
      "代理,渠道,货代收货城市,目的地港口,目的地仓库代码,目的地城市,品名,件数,实重(kg),体积重(kg),原发货成本,申报货值,离截单时间(天)",
      "飞瑞国际物流,美国空派,义乌,洛杉矶,SZ01,Los Angeles,棉质家居服,12,150,180,4200,9000,5",
    ].join("\n");

    const result = parseShipmentFileText(text, ctx);

    expect(result.fields.productName).toBe("棉质家居服");
    expect(result.fields.pieces).toBe(12);
    expect(result.fields.grossWeightKg).toBe(150);
    expect(result.fields.volumeWeightKg).toBe(180);
    expect(result.fields.originalFreight).toBe(4200);
    expect(result.fields.deadlineDays).toBe(5);
    expect(result.matches.forwarder?.id).toBe("fw-1");
    expect(result.matches.receivingCity?.id).toBe("rc-yw");
    expect(result.matches.destinationCity?.id).toBe("dc-la");
    expect(result.matches.port?.id).toBe("port-lax");
  });

  it("识别同一行内多个「标签:值」（OCR 常见输出）", () => {
    const text =
      "品名:棉质家居服 件数:12 实重:150kg 体积重:180kg 代理:飞瑞 渠道:美国空派 货代收货城市:义乌 目的地港口:洛杉矶";

    const result = parseShipmentFileText(text, ctx);

    expect(result.fields.productName).toBe("棉质家居服");
    expect(result.fields.pieces).toBe(12);
    expect(result.fields.grossWeightKg).toBe(150);
    expect(result.fields.volumeWeightKg).toBe(180);
    expect(result.matches.forwarder?.id).toBe("fw-1");
    expect(result.matches.channel?.id).toBe("ch-us");
    expect(result.matches.receivingCity?.id).toBe("rc-yw");
    expect(result.matches.port?.id).toBe("port-lax");
  });

  it("下拉项无法匹配时置空并给出提示，不阻断其他字段识别", () => {
    const text = [
      "品名：棉质家居服",
      "代理：未知代理",
      "货代收货城市：广州市",
      "渠道：未知渠道",
      "目的地仓库代码：WH99",
    ].join("\n");

    const result = parseShipmentFileText(text, ctx);

    expect(result.fields.productName).toBe("棉质家居服");
    expect(result.matches.forwarder).toBeNull();
    expect(result.matches.receivingCity).toBeNull();
    expect(result.matches.channel).toBeNull();
    expect(result.matches.warehouse).toBeNull();
    expect(result.warnings.some((warning) => warning.includes("代理"))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("货代收货城市"))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("货代渠道"))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("仓库代码"))).toBe(true);
    expect(result.missingFields).toContain("件数");
  });

  it("只有表头没有数据行时不把表头文字当成品名", () => {
    const result = parseShipmentFileText("品名,件数,实重,体积重,运费", ctx);

    expect(result.fields.productName).toBeNull();
    expect(result.fields.pieces).toBeNull();
    expect(result.recognizedFields).toEqual([]);
    expect(result.warnings.some((warning) => warning.includes("未识别到"))).toBe(true);
  });
});
