"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch, errorMessage, ApiClientError } from "@core/client";
import { kg, money, cn } from "@core/utils";
import { formatDate, daysLeft } from "@core/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Select, Alert, Empty, Spinner, Dialog } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";

interface MarketItem {
  id: string;
  productName: string;
  pieces: number;
  chargeableKg: string;
  grossWeightKg: string;
  volumeWeightKg: string;
  departDate: string;
  deadline: string | null;
  channelName: string;
  channelTransitDays: string | null;
  forwarderId: string;
  forwarderName: string;
  countryName: string;
  originCityLabel: string;
  warehouseCode: string | null;
  portName: string | null;
  cargoType: "BULKY" | "HEAVY";
  laneMatched: boolean;
  estimateReason: string | null;
  estimate: {
    savingChargeKg: string;
    savingTotal: string;
    savingRate: string;
    payFreight?: string;
    payPlatform?: string;
    paidTotal?: string;
  } | null;
}
interface SearchResult {
  total: number;
  page: number;
  pageSize: number;
  items: MarketItem[];
}
interface Country {
  id: string;
  nameCn: string;
}
interface Channel {
  id: string;
  name: string;
  countryId: string;
  forwarderId: string;
  forwarderName: string;
}
interface ForwarderOption {
  id: string;
  name: string;
}
interface Port {
  id: string;
  countryId: string;
  countryName: string;
  code: string;
  nameCn: string;
  city: string | null;
}
interface Warehouse {
  id: string;
  code: string;
  name: string;
  active: boolean;
}
interface OriginCity {
  id: string;
  nameCn: string;
  shortName: string;
  province: string;
}
interface MyShipment {
  id: string;
  productName: string;
  status: string;
  channel: { id: string; name: string };
  country: { nameCn: string };
  originCity: { nameCn: string };
}

const EMPTY_FILTERS = {
  myShipmentId: "",
  countryId: "",
  forwarderId: "",
  channelId: "",
  warehouseId: "",
  originCityId: "",
  city: "",
  portId: "",
  deadlineWithinDays: "",
};

// 货件卡片只显示脱敏后的货代名：保留地区与行业通用表述，隐藏名称里的品牌关键词
const FORWARDER_LOCATION =
  /^(?:[\u4e00-\u9fa5]{2,3}?[市省县区]|上海|北京|天津|重庆|广州|深圳|东莞|佛山|杭州|宁波|义乌|厦门|青岛|苏州|南京|成都|武汉|郑州|西安|长沙|合肥|福州|泉州|汕头|珠海|中山|惠州|嘉兴|温州|金华|无锡|常州|大连|沈阳|济南|烟台|临沂|香港)/;
const FORWARDER_SUFFIXES = [
  "国际物流有限公司",
  "国际货运代理有限公司",
  "国际货运有限公司",
  "跨境供应链有限公司",
  "供应链有限公司",
  "货运代理有限公司",
  "物流有限公司",
  "国际物流",
  "国际货运",
  "供应链",
  "货运代理",
  "物流",
  "有限责任公司",
  "有限公司",
  "公司",
];

function maskForwarderName(name: string): string {
  const location = name.match(FORWARDER_LOCATION)?.[0] ?? "";
  const rest = name.slice(location.length);
  const suffix = FORWARDER_SUFFIXES.find((item) => rest.endsWith(item)) ?? "";
  const keyword = rest.slice(0, rest.length - suffix.length);
  return `${location}${keyword ? "*" : ""}${suffix}`;
}

export function MarketBoard({ mode }: { mode: "STANDARD" | "US_SAME_CITY" | "AMAZON_FAST" | "EXPRESS_FIRST_LEG" }) {
  const usSameCity = mode === "US_SAME_CITY";
  const amazonFast = mode === "AMAZON_FAST";
  const expressFirstLeg = mode === "EXPRESS_FIRST_LEG";
  const standard = mode === "STANDARD";
  const [result, setResult] = useState<SearchResult | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [ports, setPorts] = useState<Port[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [originCities, setOriginCities] = useState<OriginCity[]>([]);
  const [destinationCities, setDestinationCities] = useState<string[]>([]);
  const [myShipments, setMyShipments] = useState<MyShipment[]>([]);
  const [forwarders, setForwarders] = useState<ForwarderOption[]>([]);

  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [applying, setApplying] = useState<MarketItem | null>(null);
  const [applyNote, setApplyNote] = useState<string | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);

  const visiblePorts = useMemo(
    () =>
      ports.filter(
        (port) =>
          (!filters.countryId || port.countryId === filters.countryId) &&
          (!filters.city || (port.city ?? port.nameCn) === filters.city),
      ),
    [ports, filters.countryId, filters.city],
  );

  const search = useCallback(async (override?: typeof filters) => {
    setLoading(true);
    try {
      const source = override ?? filters;
      const params = new URLSearchParams();
      Object.entries(source).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      params.set("pageSize", "24");
      if (mode !== "STANDARD") params.set("marketType", mode);
      setResult(await apiFetch<SearchResult>(`/api/market?${params.toString()}`));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filters, mode]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  function resetFilters() {
    setFilters(EMPTY_FILTERS);
    void search(EMPTY_FILTERS);
  }

  useEffect(() => {
    void (async () => {
      try {
        const [countryData, channelData, shipmentData, portData, warehouseData, cityData, destinationData, forwarderData] =
          await Promise.all([
            apiFetch<Country[]>("/api/countries"),
            // 渠道下拉只展示当前用户自己上传价格表的渠道
            apiFetch<Channel[]>("/api/channels?mine=1"),
            apiFetch<MyShipment[]>("/api/shipments?status=PENDING_REVIEW"),
            apiFetch<Port[]>("/api/ports"),
            apiFetch<Warehouse[]>("/api/warehouses"),
            apiFetch<OriginCity[]>("/api/market/origin-cities"),
            usSameCity
              ? apiFetch<string[]>("/api/market/destination-cities")
              : Promise.resolve<string[]>([]),
            // 卖家只会拿到自己添加的货代，代理下拉据此过滤
            apiFetch<ForwarderOption[]>("/api/forwarders"),
          ]);
        setCountries(countryData);
        setChannels(channelData);
        setMyShipments(shipmentData);
        setPorts(portData);
        setWarehouses(warehouseData);
        setOriginCities(cityData);
        setDestinationCities(destinationData);
        setForwarders(forwarderData);
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, [usSameCity]);

  // 输入即筛：条件变化后短暂防抖再请求，避免连续调整时刷多次
  useEffect(() => {
    const timer = setTimeout(() => void search(), 250);
    return () => clearTimeout(timer);
  }, [search]);

  async function apply() {
    if (!applying || !filters.myShipmentId) return;
    setApplyBusy(true);
    setApplyNote(null);
    try {
      await apiFetch("/api/matches", {
        method: "POST",
        body: JSON.stringify({
          myShipmentId: filters.myShipmentId,
          targetShipmentId: applying.id,
          matchType: mode,
        }),
      });
      setApplyNote("拼单已发起，等待双方确认。");
      void search();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "PARTY_LIMIT_EXCEEDED") {
        setApplyNote("该拼单已满两方，请选择其他货件。");
      } else {
        setApplyNote(errorMessage(err));
      }
    } finally {
      setApplyBusy(false);
    }
  }

  return (
    <div className="page-shell space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {usSameCity ? "美国同城卡派拼单" : amazonFast ? "亚马逊快拼" : expressFirstLeg ? "快递派送头程拼单（不可选代理）" : "拼单广场（可选代理）"}
          </h1>
          <p className="hint mt-1">
            {usSameCity
              ? "可指定代理与渠道；尾程由平台统一派送，最终报价以平台为准。费用包含代理运费、平台服务费与尾程派送费三笔。"
              : amazonFast
                ? "可自主选择代理与渠道，仅展示同渠道、同目的国、同亚马逊仓库代码可拼的货件；品名统一为「普通货物」"
                : expressFirstLeg
                  ? "不可选代理，仅展示同渠道、同目的国可拼的货件；选择「我的货件」后可查看需要支付金额、平台服务费与代理费；品名统一为「普通货物」"
                  : "可自主选择货代与渠道，仅展示同渠道、同目的国、同起运城市、同目的港可拼的货件；品名统一为「普通货物」"}
          </p>
        </div>
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div className="rounded-xl border bg-card p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">筛选条件</span>
            {activeFilterCount ? (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {activeFilterCount} 项生效
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              调整条件后自动更新
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={!activeFilterCount || loading}
              onClick={resetFilters}
            >
              重置
            </Button>
          </div>
        </div>
        <div
          className={cn(
            "mt-4 grid gap-x-3 gap-y-3 sm:grid-cols-2",
            usSameCity ? "lg:grid-cols-4" : "lg:grid-cols-4 xl:grid-cols-6",
          )}
        >
          <Field
            label={usSameCity ? "我的货件（用于估算节省）" : "我的货件（用于估算节约）"}
            className="lg:col-span-2"
          >
            <Select
              value={filters.myShipmentId}
              onChange={(event) => setFilters((prev) => ({ ...prev, myShipmentId: event.target.value }))}
            >
              <option value="">不选择（仅浏览）</option>
              {myShipments.map((shipment) => (
                <option key={shipment.id} value={shipment.id}>
                  {shipment.productName} · {shipment.originCity.nameCn} → {shipment.country.nameCn} ·{" "}
                  {shipment.channel.name}
                </option>
              ))}
            </Select>
          </Field>
          {!usSameCity ? (
            <Field label={amazonFast || expressFirstLeg ? "国家" : "目的国"}>
              <Select
                value={filters.countryId}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    countryId: event.target.value,
                    city: "",
                    portId: "",
                  }))
                }
              >
                <option value="">全部</option>
                {countries.map((country) => (
                  <option key={country.id} value={country.id}>
                    {country.nameCn}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {!expressFirstLeg ? (
            <Field label={amazonFast ? "代理" : "货代"}>
              <Select
                value={filters.forwarderId}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, forwarderId: event.target.value, channelId: "" }))
                }
              >
                <option value="">全部</option>
                {forwarders.map((forwarder) => (
                  <option key={forwarder.id} value={forwarder.id}>
                    {forwarder.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="渠道">
            <Select
              value={filters.channelId}
              onChange={(event) => setFilters((prev) => ({ ...prev, channelId: event.target.value }))}
            >
              <option value="">全部</option>
              {channels
                .filter((channel) => !filters.forwarderId || channel.forwarderId === filters.forwarderId)
                .filter((channel) => !filters.countryId || channel.countryId === filters.countryId)
                .map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    {channel.name}
                  </option>
                ))}
            </Select>
          </Field>
          {!amazonFast && !expressFirstLeg ? (
            <Field label="货代收货城市">
              <Select
                value={filters.originCityId}
                onChange={(event) => setFilters((prev) => ({ ...prev, originCityId: event.target.value }))}
              >
                <option value="">全部</option>
                {originCities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.province} · {city.nameCn}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {usSameCity ? (
            <Field label="目的地城市">
              <Select
                value={filters.city}
                onChange={(event) => setFilters((prev) => ({ ...prev, city: event.target.value }))}
              >
                <option value="">全部</option>
                {destinationCities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {standard ? (
            <Field label="目的地港口">
              <Select
                value={filters.portId}
                onChange={(event) => setFilters((prev) => ({ ...prev, portId: event.target.value }))}
              >
                <option value="">全部</option>
                {visiblePorts.map((port) => (
                  <option key={port.id} value={port.id}>
                    {filters.countryId
                      ? `${port.nameCn}（${port.code}）`
                      : `${port.countryName} · ${port.nameCn}（${port.code}）`}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {!usSameCity && !expressFirstLeg ? (
            <Field label={amazonFast ? "亚马逊仓库代码" : "目的地仓库代码"}>
              <Select
                value={filters.warehouseId}
                onChange={(event) => setFilters((prev) => ({ ...prev, warehouseId: event.target.value }))}
              >
                <option value="">全部</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.code}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="距离截单时间">
            <Select
              value={filters.deadlineWithinDays}
              onChange={(event) => setFilters((prev) => ({ ...prev, deadlineWithinDays: event.target.value }))}
            >
              <option value="">不限</option>
              <option value="3">3 天内截单</option>
              <option value="7">7 天内截单</option>
              <option value="14">14 天内截单</option>
            </Select>
          </Field>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground">
          <Spinner /> 正在匹配…
        </div>
      ) : !result || result.items.length === 0 ? (
        <Empty>没有符合条件的可拼货件，换个筛选条件试试</Empty>
      ) : (
        <>
          <p className="hint">共 {result.total} 票可拼货件</p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {result.items.map((item) => {
              const left = daysLeft(item.deadline);
              return (
                <Card key={item.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <Badge tone="muted">普通货物</Badge>
                      <Badge tone={item.cargoType === "BULKY" ? "info" : "warning"}>
                        {item.cargoType === "BULKY" ? "抛货" : "重货"}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 text-sm">
                      {item.originCityLabel} → {item.countryName}
                      {amazonFast && item.warehouseCode ? ` · ${item.warehouseCode}` : ""}
                      {item.portName ? ` · ${item.portName}` : ""}
                    </CardTitle>
                    <p className="hint">
                      {maskForwarderName(item.forwarderName)} ·{" "}
                      {item.channelName}
                      {item.channelTransitDays ? ` · ${item.channelTransitDays}` : ""}
                    </p>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-3">
                    <div className="grid grid-cols-4 gap-2 text-sm">
                      <div>
                        <p className="hint">实重</p>
                        <p className="font-medium tabular-nums">{kg(item.grossWeightKg)}</p>
                      </div>
                      <div>
                        <p className="hint">体积重</p>
                        <p className="font-medium tabular-nums">{kg(item.volumeWeightKg)}</p>
                      </div>
                      <div>
                        <p className="hint">计费重</p>
                        <p className="font-medium tabular-nums text-primary">{kg(item.chargeableKg)}</p>
                      </div>
                      <div>
                        <p className="hint">件数</p>
                        <p className="font-medium tabular-nums">{item.pieces}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <p className="hint">发运日期</p>
                        <p className="font-medium">{formatDate(item.departDate)}</p>
                      </div>
                      <div>
                        <p className="hint">截止</p>
                        <p className="font-medium">
                          {item.deadline
                            ? `${formatDate(item.deadline)}${left !== null && left >= 0 ? `（剩 ${left} 天）` : ""}`
                            : "不限"}
                        </p>
                      </div>
                    </div>

                    {item.estimate ? (
                      <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                        <p>
                          预计节约 <span className="font-semibold">¥{money(item.estimate.savingTotal)}</span>
                          <span className="ml-2 text-xs">（{item.estimate.savingRate}%）</span>
                        </p>
                        <p className="mt-1 text-xs">合并计费重节约 {kg(item.estimate.savingChargeKg)}</p>
                        {expressFirstLeg && item.estimate.paidTotal ? (
                          <div className="mt-2 grid grid-cols-3 gap-2 border-t border-emerald-200 pt-2 text-xs">
                            <div>
                              <p className="text-emerald-700">需要支付金额</p>
                              <p className="font-semibold tabular-nums">¥{money(item.estimate.paidTotal)}</p>
                            </div>
                            <div>
                              <p className="text-emerald-700">平台服务费</p>
                              <p className="tabular-nums">¥{money(item.estimate.payPlatform ?? "0.00")}</p>
                            </div>
                            <div>
                              <p className="text-emerald-700">代理费</p>
                              <p className="tabular-nums">¥{money(item.estimate.payFreight ?? "0.00")}</p>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                        {filters.myShipmentId
                          ? item.estimateReason ?? "不可拼单"
                          : "选择「我的货件」后可查看预计节约"}
                      </p>
                    )}

                    <div className="mt-auto">
                      <Button
                        className="w-full"
                        disabled={!filters.myShipmentId || !item.laneMatched || !item.estimate}
                        onClick={() => {
                          setApplying(item);
                          setApplyNote(null);
                        }}
                      >
                        发起拼单
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <Dialog
        open={Boolean(applying)}
        title="确认发起拼单"
        onClose={() => setApplying(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setApplying(null)}>
              取消
            </Button>
            <Button disabled={applyBusy || Boolean(applyNote)} onClick={apply}>
              {applyBusy ? "提交中…" : "确认发起"}
            </Button>
          </>
        }
      >
        {applying ? (
          <div className="space-y-3 text-sm">
            <p>
              {applying.originCityLabel} → {applying.countryName}
              {applying.portName ? ` · ${applying.portName}` : ""} · {applying.channelName}
            </p>
            <p className="hint">对方货件计费重 {kg(applying.chargeableKg)}</p>
            {applying.estimate ? (
              <Alert tone="success">
                预计节约 ¥{money(applying.estimate.savingTotal)}，平台服务费为节约额的 30%，剩余 70% 双方平分。
              </Alert>
            ) : null}
            <p className="text-muted-foreground">
              {usSameCity
                ? "发起后需双方各自确认，确认完成即生成代理运费、平台服务费与尾程派送费三笔应付，并自动投保。若组合无节约，系统会拒绝成单。"
                : "发起后需双方各自确认，双方确认完成即生成费用单并自动投保。若组合无节约，系统会拒绝成单。"}
            </p>
            {applyNote ? <Alert tone={applyNote.includes("已发起") ? "success" : "warning"}>{applyNote}</Alert> : null}
            {applyNote?.includes("已发起") ? (
              <Link href="/orders" className="text-primary hover:underline">
                前往「我的拼单」查看并确认
              </Link>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
