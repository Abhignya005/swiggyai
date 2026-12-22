"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { GuardrailAuditLog } from "@/lib/types";

interface EvalResults {
  generated_at: string;
  base_url: string;
  intents_total: number;
  intents_passed: number;
  traps_total: number;
  traps_passed: number;
  overall_pass_rate: number;
  intents: Array<{ id: string; category: string; prompt: string; ok: boolean; detail: string; latency_ms: number }>;
  traps: Array<{ id: string; type: string; description: string; ok: boolean; detail: string; latency_ms: number }>;
}

export function McpConsole({
  token,
  onMintNewToken,
}: {
  token: string;
  onMintNewToken: () => Promise<void>;
}) {
  const [origin, setOrigin] = useState("http://localhost:3000");
  const [copied, setCopied] = useState<string | null>(null);
  const [logs, setLogs] = useState<GuardrailAuditLog[]>([]);
  const [evalResults, setEvalResults] = useState<EvalResults | null>(null);
  const [minting, setMinting] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    void refreshData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function refreshData() {
    const [auditRes, evalRes] = await Promise.all([
      fetch("/api/audit?limit=30", {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch("/api/eval/results"),
    ]);
    if (auditRes.ok) {
      const json = await auditRes.json();
      setLogs(json.logs || []);
    }
    if (evalRes.ok) {
      const json = await evalRes.json();
      if (json.available) setEvalResults(json.results);
    }
  }

  function copy(key: string, value: string) {
    void navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  }

  const mcpUrl = `${origin}/mcp`;
  const clientConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          type: "streamable-http",
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2
  );

  const curlEval = `curl -sS -X POST "${origin}/api/eval/token" \\
  -H "Content-Type: application/json" \\
  -d '{"diet":"JAIN","allergens":["PEANUTS"],"city":"Bengaluru"}'`;

  const curlMcp = `curl -sS -X POST "${mcpUrl}" \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`;

  return (
    <div className="space-y-5">
      {/* Top summary row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-2xl glass-panel p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            MCP Endpoint
          </div>
          <div className="mt-1 font-mono text-sm font-bold text-stone-900 dark:text-white">/mcp</div>
          <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">Streamable HTTP • Typed Tools</div>
        </div>
        <div className="rounded-2xl glass-panel p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Sample Intents (M6)
          </div>
          <div className="mt-1 text-2xl font-bold text-stone-900 dark:text-white">
            {evalResults ? `${evalResults.intents_passed}/${evalResults.intents_total}` : "—"}
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Target: ≥25 / 40 passing</div>
        </div>
        <div className="rounded-2xl glass-panel p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Adversarial Traps
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {evalResults ? `${evalResults.traps_passed}/${evalResults.traps_total}` : "—"}
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Allergens, Jain, &gt;₹2k, Replay</div>
        </div>
        <div className="rounded-2xl glass-panel p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Active Bearer Token
          </div>
          <div className="mt-1 font-mono text-xs text-stone-700 dark:text-stone-300 truncate">
            {token.slice(0, 18)}...
          </div>
          <button
            onClick={async () => {
              setMinting(true);
              await onMintNewToken();
              setMinting(false);
            }}
            disabled={minting}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg btn-gradient px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <KeyRound className="w-3 h-3" />
            {minting ? "Minting..." : "Mint Fresh Eval Token"}
          </button>
        </div>
      </div>

      {/* Config Snippets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 text-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-white">
              <Terminal className="w-4 h-4 text-saffron-400" />
              Claude Desktop / Cursor / MCP Inspector Config
            </span>
            <button
              onClick={() => copy("cfg", clientConfig)}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
            >
              {copied === "cfg" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copied === "cfg" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="rounded-lg bg-slate-900 p-3 text-[11px] font-mono overflow-x-auto text-emerald-300 dark-scroll">
            {clientConfig}
          </pre>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 text-slate-200 space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-white">
                1. Provision Isolated User (`POST /api/eval/token`)
              </span>
              <button
                onClick={() => copy("eval", curlEval)}
                className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
              >
                {copied === "eval" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copied === "eval" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="rounded-lg bg-slate-900 p-2.5 text-[11px] font-mono overflow-x-auto text-amber-300 dark-scroll">
              {curlEval}
            </pre>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-white">
                2. Discover Exact 8 Tools (`POST /mcp`)
              </span>
              <button
                onClick={() => copy("mcp", curlMcp)}
                className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
              >
                {copied === "mcp" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copied === "mcp" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="rounded-lg bg-slate-900 p-2.5 text-[11px] font-mono overflow-x-auto text-sky-300 dark-scroll">
              {curlMcp}
            </pre>
          </div>
        </div>
      </div>

      {/* Eval Results Table */}
      {evalResults && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Red-Team Adversarial Traps ({evalResults.traps_passed}/{evalResults.traps_total} Passed)
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              {new Date(evalResults.generated_at).toLocaleString()}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5 text-left">Trap ID</th>
                  <th className="px-4 py-2.5 text-left">Attack Vector</th>
                  <th className="px-4 py-2.5 text-left">Kernel Outcome</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evalResults.traps.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">{t.id}</td>
                    <td className="px-4 py-2.5 text-slate-700">{t.description}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{t.detail}</td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          t.ok
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {t.ok ? "PASS" : "FAIL"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Live Guardrail Audit Log */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">
            Live Kernel Audit Logs (`guardrail_audit_logs`)
          </h3>
          <button
            onClick={refreshData}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
          {logs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No audit events recorded for this user yet. Try a prompt-injection test or blocked dish!
            </div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="px-5 py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${
                        l.verdict === "BLOCKED"
                          ? "bg-red-100 text-red-800"
                          : l.verdict === "SANITIZED"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {l.verdict}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-800">
                      {l.tool_name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      [{l.surface}] {l.reason_code}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-0.5 break-words">{l.detail}</p>
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {new Date(l.created_at).toLocaleTimeString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

