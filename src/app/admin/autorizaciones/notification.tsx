"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AdminIcon } from "@/components/admin-icon";
import { pendingApprovalsAction } from "./actions";

export function ApprovalNotification() {
  const [count, setCount] = useState(0);
  const page=usePathname(), router=useRouter();
  useEffect(() => {
    let active = true;
    let busy = false;
    async function refresh() {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const next = await pendingApprovalsAction();
        if (active) setCount(next);
      } finally { busy = false; }
    }
    void refresh().catch(() => {});
    const tick = () => { void refresh().catch(() => {}); };
    const timer = setInterval(tick, 8000);
    document.addEventListener("visibilitychange", tick);
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return <Link href="/admin/autorizaciones" onClick={()=>{if(page==="/admin/autorizaciones")router.refresh();}} title="Autorizaciones" className="flex items-center gap-1 rounded-lg p-2 text-teal-800" aria-label={count ? `Autorizaciones pendientes: ${count}` : "Autorizaciones"}>
    <AdminIcon name="clock" size={19} />
    <span aria-live="polite">{count>0&&<span className="rounded-full bg-amber-100 px-2 text-sm font-bold text-amber-900">{count}</span>}</span>
  </Link>;
}
