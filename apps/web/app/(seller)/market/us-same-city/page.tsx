"use client";

import { MarketBoard } from "@/components/market/market-board";
import { SupportChatWidget } from "@/components/chat/support-chat-widget";

export default function UsSameCityMarketPage() {
  return (
    <>
      <MarketBoard mode="US_SAME_CITY" />
      <SupportChatWidget context="美国同城卡派拼单（超大件、大货）" />
    </>
  );
}
