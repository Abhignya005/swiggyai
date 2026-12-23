"use client";

import React, { useEffect, useState } from "react";
import { OpsAdminHub } from "@/components/OpsAdminHub";
import { BrandLogo } from "@/components/ui/BrandMark";

export default function MerchantPortalPage() {
  const [token, setToken] = useState("");
  const [role, setRole] = useState("GUEST");

  useEffect(() => {
    const saved = window.localStorage.getItem("twiggy_genie_token") || "";
    setToken(saved);
    if (saved) {
      void fetch("/api/profile", { headers: { Authorization: `Bearer ${saved}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => j?.user?.role && setRole(j.user.role));
    }
  }, []);

  return (
    <main className="mx-auto max-w-6xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <BrandLogo showTagline />
        <a href="/" className="text-xs font-semibold text-[#FF6B35] hover:underline">Back to Customer App</a>
      </div>
      <div className="glass-panel p-5">
        <h1 className="font-display text-xl font-bold mb-1">Merchant Portal</h1>
        <p className="text-xs text-stone-500 mb-4">Manage restaurant menus, quarantine alerts, and privacy-preserving demand insights (RBAC enforced server-side).</p>
        <OpsAdminHub
          token={token}
          userRole={role}
          onSwitchToken={async (tok) => {
            window.localStorage.setItem("twiggy_genie_token", tok);
            setToken(tok);
            const r = await fetch("/api/profile", { headers: { Authorization: `Bearer ${tok}` } });
            if (r.ok) setRole((await r.json()).user.role);
          }}
          onToast={() => {}}
        />
      </div>
    </main>
  );
}
