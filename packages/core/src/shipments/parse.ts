import { normalizeText } from "../sensitive";

export interface ShipmentParseContext {
  forwarders: { id: string; name: string }[];
  channels: {
    id: string;
    name: string;
    countryId: string;
    countryName: string;
    forwarderId: string;
    forwarderName: string;
  }[];
  receivingCities: { id: string; name: string }[];
  destinationCities: { id: string; name: string }[];
  ports: { id: string; countryId: string; code: string; nameCn: string; nameEn: string }[];
  warehouses: { id: string; code: string; name: string }[];
}

export interface ShipmentRecognizedFields {
  productName: string | null;
  pieces: number | null;
  grossWeightKg: number | null;
  volumeWeightKg: number | null;
  originalFreight: number | null;
  declaredValue: number | null;
  deadlineDays: number | null;
}

export interface ShipmentRecognizedMatches {
  forwarder: { id: string; name: string } | null;
  channel: { id: string; name: string; countryId: string } | null;
  receivingCity: { id: string; name: string } | null;
  port: { id: string; code: string; nameCn: string; countryId: string } | null;
  warehouse: { id: string; code: string } | null;
  destinationCity: { id: string; name: string } | null;
}

export interface ShipmentRecognitionResult {
  fields: ShipmentRecognizedFields;
  matches: ShipmentRecognizedMatches;
  /** 已识别字段的中文名，便于前端提示 */
  recognizedFields: string[];
  /** 仍缺失的必填字段中文名 */
  missingFields: string[];
  warnings: string[];
  /** 从文件中读到的原始文本，便于人工核对 */
  rawTexts: {
    forwarder: string | null;
    channel: string | null;
    country: string | null;
    receivingCity: string | null;
    destinationCity: string | null;
    warehouse: string | null;
    port: string | null;
  };
}

type ColumnKind =
  | "productName"
  | "pieces"
  | "grossWeightKg"
  | "volumeWeightKg"
  | "originalFreight"
  | "declaredValue"
  | "deadlineDays"
  | "forwarder"
  | "channel"
  | "country"
  | "receivingCity"
  | "destinationCity"
  | "warehouse"
  | "port";

const FIELD_LABELS: Record<keyof ShipmentRecognizedFields, string> = {
  productName: "品名",
  pieces: "件数",
  grossWeightKg: "实重",
  volumeWeightKg: "体积重",
  originalFreight: "原发货成本",
  declaredValue: "申报货值",
  deadlineDays: "离截单时间",
};

const REQUIRED_FIELDS: (keyof ShipmentRecognizedFields)[] = [
  "productName",
  "pieces",
  "grossWeightKg",
  "volumeWeightKg",
  "originalFreight",
  "deadlineDays",
];

const COLUMN_RULES: { kind: ColumnKind; test: RegExp }[] = [
  { kind: "productName", test: /品名|货物名称|商品名称|产品名称|product\s*name|description|goods/i },
  { kind: "pieces", test: /件数|箱数|总箱数|总件数|pieces|cartons?|ctns?|pcs|qty|quantity/i },
  { kind: "volumeWeightKg", test: /体积重|体积重量|volumetric|volume\s*weight/i },
  { kind: "grossWeightKg", test: /毛重|总毛重|整票实重|实重|gross|g\.?\s*w\.?/i },
  { kind: "originalFreight", test: /原发货成本|发货成本|原运费|运费|freight|shipping\s*cost/i },
  { kind: "declaredValue", test: /申报货值|货值|declared|invoice\s*value/i },
  { kind: "deadlineDays", test: /离截单时间|离截单|截单时间|截单天数|deadline/i },
  { kind: "receivingCity", test: /货代收货城市|收货城市|收货地|receiving/i },
  { kind: "destinationCity", test: /目的地城市|目的城市|destination\s*city/i },
  { kind: "warehouse", test: /仓库|warehouse/i },
  { kind: "port", test: /目的地港口|目的港|港口|port/i },
  { kind: "channel", test: /货代渠道|渠道|channel/i },
  { kind: "forwarder", test: /代理|货代|forwarder/i },
  { kind: "country", test: /目的国|国家|country/i },
];

/** 表头/标签专用：去掉空格与冒号后再匹配 */
function classifyLabel(raw: string): ColumnKind | null {
  const text = raw.replace(/[\s:：]/g, "");
  if (text === "" || text.length > 16) return null;
  for (const rule of COLUMN_RULES) {
    if (rule.test.test(text)) return rule.kind;
  }
  return null;
}

function classifyHeader(raw: string): ColumnKind | null {
  const text = raw.replace(/\s+/g, "");
  if (text === "") return null;
  for (const rule of COLUMN_RULES) {
    if (rule.test.test(text)) return rule.kind;
  }
  return null;
}

/** 兼容逗号/制表符/分号分隔，并简单处理双引号包裹 */
function splitCells(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (!quoted && (char === "," || char === "\t" || char === ";" || char === "，")) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

// 用于拆分「一行内多个 标签:值」的 OCR 结果（如：代理:飞瑞 渠道:美国空派）
const LABEL_TOKENS = [
  "货代收货城市",
  "目的地仓库代码",
  "目的地城市",
  "目的地港口",
  "离截单时间",
  "原发货成本",
  "收货城市",
  "目的地仓库",
  "截单时间",
  "货代渠道",
  "仓库代码",
  "申报货值",
  "发货成本",
  "原运费",
  "体积重量",
  "货物名称",
  "商品名称",
  "产品名称",
  "体积重",
  "目的港",
  "目的国",
  "代理",
  "货代",
  "渠道",
  "仓库",
  "运费",
  "品名",
  "总件数",
  "总箱数",
  "件数",
  "箱数",
  "总毛重",
  "毛重",
  "实重",
].sort((a, b) => b.length - a.length);

function parseInlinePairs(line: string): { kind: ColumnKind; value: string }[] {
  const hits: { index: number; label: string; kind: ColumnKind }[] = [];
  for (const token of LABEL_TOKENS) {
    let from = 0;
    while (from < line.length) {
      const index = line.indexOf(token, from);
      if (index === -1) break;
      const kind = classifyLabel(token);
      if (kind) hits.push({ index, label: token, kind });
      from = index + token.length;
    }
  }
  hits.sort((a, b) => a.index - b.index || b.label.length - a.label.length);

  const filtered: typeof hits = [];
  for (const hit of hits) {
    const previous = filtered[filtered.length - 1];
    if (previous && hit.index < previous.index + previous.label.length) continue;
    filtered.push(hit);
  }

  const pairs: { kind: ColumnKind; value: string }[] = [];
  filtered.forEach((hit, index) => {
    const start = hit.index + hit.label.length;
    const end = index + 1 < filtered.length ? filtered[index + 1].index : line.length;
    const value = line
      .slice(start, end)
      .replace(/^[\s:：]+/, "")
      .trim();
    if (value !== "") pairs.push({ kind: hit.kind, value });
  });
  return pairs;
}

const INLINE_RULES: { kind: ColumnKind; pattern: RegExp }[] = [
  { kind: "pieces", pattern: /(?:件数|总件数|箱数|pieces|cartons?|ctns?|pcs)[^\d\n]{0,6}(\d{1,4})/i },
  {
    kind: "volumeWeightKg",
    pattern: /(?:体积重|体积重量|volumetric\s*weight|volume\s*weight)[^\d\n]{0,6}([\d.,]+)\s*(?:kg|公斤|千克)?/i,
  },
  {
    kind: "grossWeightKg",
    pattern: /(?:毛重|总毛重|整票实重|实重|gross\s*weight|g\.?\s*w\.?)[^\d\n]{0,6}([\d.,]+)\s*(?:kg|公斤|千克)?/i,
  },
  { kind: "originalFreight", pattern: /(?:原发货成本|发货成本|原运费|运费|freight)[^\d\n]{0,6}([\d.,]+)/i },
  { kind: "declaredValue", pattern: /(?:申报货值|货值|declared\s*value)[^\d\n]{0,6}([\d.,]+)/i },
  {
    kind: "deadlineDays",
    pattern: /(?:离截单时间|离截单|截单时间|截单天数|deadline)[^\d\n]{0,6}(\d{1,3})/i,
  },
];

/** 从「表头 + 数据行」式表格中取第一行数据 */
function parseTable(lines: string[]): Partial<Record<ColumnKind, string>> {
  for (let i = 0; i < lines.length; i += 1) {
    const headerCells = splitCells(lines[i]);
    if (headerCells.length < 3) continue;
    const kinds = headerCells.map((cell) => classifyHeader(cell));
    if (kinds.filter(Boolean).length < 3) continue;

    for (let j = i + 1; j < lines.length; j += 1) {
      const dataCells = splitCells(lines[j]);
      if (dataCells.every((cell) => cell === "")) continue;
      const values: Partial<Record<ColumnKind, string>> = {};
      kinds.forEach((kind, index) => {
        if (kind && dataCells[index]) values[kind] = dataCells[index];
      });
      if (Object.keys(values).length > 0) return values;
      break;
    }
  }
  return {};
}

/** 从「标签: 值」或「标签,值」式文本中取字段 */
function parseLabelledRows(lines: string[]): Partial<Record<ColumnKind, string>> {
  const values: Partial<Record<ColumnKind, string>> = {};
  const put = (kind: ColumnKind, raw: string) => {
    if (values[kind] === undefined && raw.trim() !== "") values[kind] = raw.trim();
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "") continue;

    if (/[:：]/.test(trimmed)) {
      for (const pair of parseInlinePairs(trimmed)) put(pair.kind, pair.value);
      continue;
    }

    const cells = splitCells(trimmed);
    if (cells.length < 2) continue;
    const labelFlags = cells.map((cell) => classifyLabel(cell) !== null);
    const labelCount = labelFlags.filter(Boolean).length;

    if (labelCount >= 2) {
      // 「标签,值,标签,值」横向排列：逐对取值；纯表头行（全是标签）直接跳过
      let pairs = 0;
      let alternating = cells.length % 2 === 0;
      for (let index = 0; alternating && index + 1 < cells.length; index += 2) {
        if (labelFlags[index] && !labelFlags[index + 1] && cells[index + 1] !== "") {
          pairs += 1;
        } else {
          alternating = false;
        }
      }
      if (alternating && pairs >= 2) {
        for (let index = 0; index + 1 < cells.length; index += 2) {
          const kind = classifyLabel(cells[index]);
          if (kind) put(kind, cells[index + 1]);
        }
      }
      continue;
    }

    const kind = classifyLabel(cells[0]);
    if (kind) put(kind, cells[1]);
  }
  return values;
}

function parseInline(text: string): Partial<Record<ColumnKind, string>> {
  const values: Partial<Record<ColumnKind, string>> = {};
  for (const rule of INLINE_RULES) {
    const hit = text.match(rule.pattern);
    if (hit && hit[1]) values[rule.kind] = hit[1].trim();
  }
  return values;
}

function parseNumber(raw: string | undefined, options?: { integer?: boolean; max?: number }): number | null {
  if (!raw) return null;
  const hit = raw.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  if (!hit) return null;
  const value = Number(hit[0]);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (options?.integer && !Number.isInteger(value)) return null;
  if (options?.max !== undefined && value > options.max) return null;
  return value;
}

const LABEL_WORDS = new Set(
  [
    "品名",
    "货物名称",
    "商品名称",
    "产品名称",
    "件数",
    "箱数",
    "毛重",
    "实重",
    "体积重",
    "原发货成本",
    "发货成本",
    "原运费",
    "运费",
    "申报货值",
    "货值",
    "离截单时间",
    "截单时间",
    "截单天数",
    "代理",
    "货代",
    "渠道",
    "货代收货城市",
    "收货城市",
    "目的地城市",
    "目的地港口",
    "目的地仓库代码",
    "仓库代码",
    "目的国",
  ].map((word) => normalizeText(word)),
);

function sanitizeText(raw: string | undefined, maxLength: number): string | null {
  if (!raw) return null;
  const value = raw.replace(/\s+/g, " ").trim();
  if (value === "" || LABEL_WORDS.has(normalizeText(value))) return null;
  return value.slice(0, maxLength);
}

function matchCity(
  raw: string | undefined,
  cities: { id: string; name: string }[],
): { item: { id: string; name: string } | null; ambiguous: boolean } {
  const needle = normalizeText(raw);
  if (!needle) return { item: null, ambiguous: false };

  const exact = cities.find((city) => normalizeText(city.name) === needle);
  if (exact) return { item: exact, ambiguous: false };

  const matches = cities.filter((city) => {
    const name = normalizeText(city.name);
    return (name.length >= 2 && needle.includes(name)) || (needle.length >= 2 && name.includes(needle));
  });
  if (matches.length === 1) return { item: matches[0], ambiguous: false };
  return { item: null, ambiguous: matches.length > 1 };
}

function matchForwarder(
  raw: string | undefined,
  forwarders: { id: string; name: string }[],
): { item: { id: string; name: string } | null; ambiguous: boolean } {
  const needle = normalizeText(raw);
  if (!needle) return { item: null, ambiguous: false };

  const exact = forwarders.find((forwarder) => normalizeText(forwarder.name) === needle);
  if (exact) return { item: exact, ambiguous: false };

  const matches = forwarders.filter((forwarder) => {
    const name = normalizeText(forwarder.name);
    return (name.length >= 2 && needle.includes(name)) || (needle.length >= 2 && name.includes(needle));
  });
  if (matches.length === 1) return { item: matches[0], ambiguous: false };
  return { item: null, ambiguous: matches.length > 1 };
}

function matchChannel(
  raw: string | undefined,
  channels: ShipmentParseContext["channels"],
  forwarderId: string | null,
): { item: ShipmentParseContext["channels"][number] | null; ambiguous: boolean } {
  const needle = normalizeText(raw);
  if (!needle) return { item: null, ambiguous: false };

  const pool = forwarderId ? channels.filter((channel) => channel.forwarderId === forwarderId) : channels;

  const exact = pool.find(
    (channel) =>
      normalizeText(channel.name) === needle ||
      normalizeText(`${channel.countryName}${channel.name}`) === needle,
  );
  if (exact) return { item: exact, ambiguous: false };

  const matches = pool.filter((channel) => {
    const name = normalizeText(channel.name);
    if (name.length >= 2 && needle.includes(name)) return true;
    if (needle.length >= 2 && name.includes(needle)) return true;
    const forwarder = normalizeText(channel.forwarderName);
    return forwarder.length >= 2 && needle.includes(forwarder);
  });
  if (matches.length === 1) return { item: matches[0], ambiguous: false };

  const byForwarder = matches.filter((channel) => {
    const forwarder = normalizeText(channel.forwarderName);
    return forwarder.length >= 2 && needle.includes(forwarder);
  });
  if (byForwarder.length === 1) return { item: byForwarder[0], ambiguous: false };
  return { item: null, ambiguous: matches.length > 1 };
}

function matchWarehouse(
  raw: string | undefined,
  warehouses: ShipmentParseContext["warehouses"],
): { item: ShipmentParseContext["warehouses"][number] | null; ambiguous: boolean } {
  const needle = normalizeText(raw);
  if (!needle) return { item: null, ambiguous: false };

  const exact = warehouses.find(
    (warehouse) => normalizeText(warehouse.code) === needle || normalizeText(warehouse.name) === needle,
  );
  if (exact) return { item: exact, ambiguous: false };

  const matches = warehouses.filter((warehouse) => {
    const code = normalizeText(warehouse.code);
    return code.length >= 2 && needle.includes(code);
  });
  if (matches.length === 1) return { item: matches[0], ambiguous: false };
  return { item: null, ambiguous: matches.length > 1 };
}

function matchPort(
  raw: string | undefined,
  ports: ShipmentParseContext["ports"],
  countryId: string | null,
): { item: ShipmentParseContext["ports"][number] | null; ambiguous: boolean } {
  const needle = normalizeText(raw);
  if (!needle) return { item: null, ambiguous: false };

  const pool = countryId ? ports.filter((port) => port.countryId === countryId) : ports;
  const exact = pool.find(
    (port) =>
      normalizeText(port.code) === needle ||
      normalizeText(port.nameCn) === needle ||
      normalizeText(port.nameEn) === needle,
  );
  if (exact) return { item: exact, ambiguous: false };

  const matches = pool.filter((port) => {
    const code = normalizeText(port.code);
    const name = normalizeText(port.nameCn);
    return (
      (code.length >= 2 && needle.includes(code)) ||
      (name.length >= 2 && (needle.includes(name) || name.includes(needle)))
    );
  });
  if (matches.length === 1) return { item: matches[0], ambiguous: false };
  return { item: null, ambiguous: matches.length > 1 };
}

/**
 * 解析货件上传文件文本，返回可直接回填表单的字段。
 * 只做识别，不落库；无法匹配平台预置数据的项返回 null 并给出提示，由卖家手动选择。
 */
export function parseShipmentFileText(text: string, ctx: ShipmentParseContext): ShipmentRecognitionResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

  const tableValues = parseTable(lines);
  const labelledValues = parseLabelledRows(lines);
  const inlineValues = parseInline(text);
  const values: Partial<Record<ColumnKind, string>> = {
    ...inlineValues,
    ...labelledValues,
    ...tableValues,
  };

  const fields: ShipmentRecognizedFields = {
    productName: sanitizeText(values.productName, 120),
    pieces: parseNumber(values.pieces, { integer: true, max: 999 }),
    grossWeightKg: parseNumber(values.grossWeightKg, { max: 100000 }),
    volumeWeightKg: parseNumber(values.volumeWeightKg, { max: 100000 }),
    originalFreight: parseNumber(values.originalFreight, { max: 10_000_000 }),
    declaredValue: parseNumber(values.declaredValue, { max: 100_000_000 }),
    deadlineDays: parseNumber(values.deadlineDays, { integer: true, max: 365 }),
  };

  const warnings: string[] = [];

  const forwarderMatch = matchForwarder(values.forwarder, ctx.forwarders);
  const channelMatch = matchChannel(values.channel, ctx.channels, forwarderMatch.item?.id ?? null);
  const receivingCityMatch = matchCity(values.receivingCity, ctx.receivingCities);
  const destinationCityMatch = matchCity(values.destinationCity, ctx.destinationCities);
  const warehouseMatch = matchWarehouse(values.warehouse, ctx.warehouses);

  const channelCountryId = channelMatch.item?.countryId ?? null;
  const portMatch = matchPort(values.port, ctx.ports, channelCountryId);

  const rawTexts = {
    forwarder: sanitizeText(values.forwarder, 60),
    channel: sanitizeText(values.channel, 60),
    country: sanitizeText(values.country, 60),
    receivingCity: sanitizeText(values.receivingCity, 60),
    destinationCity: sanitizeText(values.destinationCity, 60),
    warehouse: sanitizeText(values.warehouse, 60),
    port: sanitizeText(values.port, 60),
  };

  if (rawTexts.forwarder && !forwarderMatch.item) {
    warnings.push(`未能匹配代理「${rawTexts.forwarder}」，请手动选择`);
  } else if (forwarderMatch.ambiguous) {
    warnings.push("代理匹配到多个候选，请手动确认");
  }

  if (rawTexts.channel && !channelMatch.item) {
    warnings.push(`未能匹配货代渠道「${rawTexts.channel}」，请手动选择`);
  } else if (channelMatch.ambiguous) {
    warnings.push("货代渠道匹配到多个候选，请手动确认");
  }

  if (rawTexts.receivingCity && !receivingCityMatch.item) {
    warnings.push(`未能匹配货代收货城市「${rawTexts.receivingCity}」，请手动选择`);
  } else if (receivingCityMatch.ambiguous) {
    warnings.push("货代收货城市匹配到多个候选，请手动确认");
  }

  if (rawTexts.destinationCity && !destinationCityMatch.item) {
    warnings.push(`未能匹配目的地城市「${rawTexts.destinationCity}」，请手动选择`);
  } else if (destinationCityMatch.ambiguous) {
    warnings.push("目的地城市匹配到多个候选，请手动确认");
  }

  if (rawTexts.warehouse && !warehouseMatch.item) {
    warnings.push(`未能匹配仓库代码「${rawTexts.warehouse}」，请手动选择`);
  }

  if (rawTexts.port && !portMatch.item) {
    warnings.push(
      channelCountryId
        ? `该渠道目的国下未找到港口「${rawTexts.port}」，请手动选择`
        : `未能匹配目的地港口「${rawTexts.port}」，请手动选择`,
    );
  } else if (portMatch.ambiguous) {
    warnings.push("目的地港口匹配到多个候选，请手动确认");
  }

  const recognizedFields = (Object.keys(FIELD_LABELS) as (keyof ShipmentRecognizedFields)[])
    .filter((key) => fields[key] !== null)
    .map((key) => FIELD_LABELS[key]);

  const missingFields = REQUIRED_FIELDS.filter((key) => fields[key] === null).map((key) => FIELD_LABELS[key]);

  if (recognizedFields.length === 0) {
    warnings.push("未识别到可用字段，请检查文件内容是否包含「品名 / 件数 / 实重 / 体积重」等标签");
  }

  return {
    fields,
    matches: {
      forwarder: forwarderMatch.item
        ? { id: forwarderMatch.item.id, name: forwarderMatch.item.name }
        : null,
      channel: channelMatch.item
        ? { id: channelMatch.item.id, name: channelMatch.item.name, countryId: channelMatch.item.countryId }
        : null,
      receivingCity: receivingCityMatch.item
        ? { id: receivingCityMatch.item.id, name: receivingCityMatch.item.name }
        : null,
      port: portMatch.item
        ? {
            id: portMatch.item.id,
            code: portMatch.item.code,
            nameCn: portMatch.item.nameCn,
            countryId: portMatch.item.countryId,
          }
        : null,
      warehouse: warehouseMatch.item
        ? { id: warehouseMatch.item.id, code: warehouseMatch.item.code }
        : null,
      destinationCity: destinationCityMatch.item
        ? { id: destinationCityMatch.item.id, name: destinationCityMatch.item.name }
        : null,
    },
    recognizedFields,
    missingFields,
    warnings,
    rawTexts,
  };
}
