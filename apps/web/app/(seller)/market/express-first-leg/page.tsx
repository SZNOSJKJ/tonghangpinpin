"use client";

import { MarketBoard } from "@/components/market/market-board";
import { SupportChatWidget } from "@/components/chat/support-chat-widget";

export default function ExpressFirstLegMarketPage() {
  return (
    <>
      <MarketBoard mode="EXPRESS_FIRST_LEG" />
      <SupportChatWidget context="快递派送头程拼单" />
    </>
  );
}
