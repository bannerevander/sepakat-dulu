import type { Metadata } from "next";
import id from "@/i18n/id.json";
import { RuangChat } from "@/components/app/RuangChat";

export const metadata: Metadata = { title: id.app.ruangChat.judul, robots: { index: false } };

export default function HalamanChat() {
  return <RuangChat sisi="pembeli" dasar="/pembeli/chat" />;
}
