"use client";
import { useState } from "react";
import { useLRouter } from "@/i18n/client";
import type { Notification } from "@/lib/agency/notify";
import { NotificationItem } from "./NotificationBell";

/** Lista de avisos de un día: al abrir uno se marca como leído y lleva a su sitio. */
export function NotificationList({ items }: { items: Notification[] }) {
  const router = useLRouter();
  const [list, setList] = useState(items);
  const open = (n: Notification) => {
    if (!n.read_at) {
      setList((xs) => xs.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      void fetch("/api/panel/avisos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: [n.id] }) }).catch(() => {});
    }
    router.push(n.href ?? "/panel/avisos");
  };
  return <ul className="nb-page card">{list.map((n) => <li key={n.id}><NotificationItem n={n} onOpen={open} /></li>)}</ul>;
}
