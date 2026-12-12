"use client";

import { MarketBoard } from "@/components/market/market-board";
import { SupportChatWidget } from "@/components/chat/support-chat-widget";

export default function MarketPage() {
  return (
    <>
      <MarketBoard mode="STANDARD" />
      <SupportChatWidget context="拼单广场" />
    </>
  );
}
