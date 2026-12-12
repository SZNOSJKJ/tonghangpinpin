"use client";

import { MarketBoard } from "@/components/market/market-board";
import { SupportChatWidget } from "@/components/chat/support-chat-widget";

export default function AmazonFastMarketPage() {
  return (
    <>
      <MarketBoard mode="AMAZON_FAST" />
      <SupportChatWidget context="亚马逊快拼" />
    </>
  );
}
