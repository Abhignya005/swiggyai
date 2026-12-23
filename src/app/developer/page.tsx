"use client";

import React, { useEffect, useState } from "react";
import { McpConsole } from "@/components/McpConsole";
import { BrandLogo } from "@/components/ui/BrandMark";

export default function DeveloperPortalPage() {
  const [token, setToken] = useState("");

  useEffect(() => {
    const saved = window.localStorage.getItem("twiggy_genie_token") || "";
    setToken(saved);
  }, []);

  async function mint() {
    const r = await fetch("/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diet: "JAIN", allergens: ["PEANUTS"], city: "Bengaluru" }),
    });
    if (r.ok) {
      const j = await r.json();
      setToken(j.token);
      window.localStorage.setItem("twiggy_genie_token", j.token);
    }
  }

  return (
    <main className="mx-auto max-w-6xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <BrandLogo showTagline />
        <a href="/" className="text-xs font-semibold text-[#FF6B35] hover:underline">Back to Customer App</a>
      </div>
      <div className="glass-panel p-5">
        <h1 className="font-display text-xl font-bold mb-1">Developer &amp; MCP Console</h1>
        <p className="text-xs text-stone-500 mb-4">Isolated developer view for MCP tools, evaluation results, and audit traces (kept off the consumer navigation).</p>
        {token ? (
          <McpConsole token={token} onMintNewToken={mint} />
        ) : (
          <button onClick={() => void mint()} className="btn-gradient rounded-xl px-4 py-2 text-xs font-semibold text-white">
            Start Developer Session
          </button>
        )}
      </div>
    </main>
  );
}
