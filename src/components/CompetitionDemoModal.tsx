"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  Camera,
  CheckCircle2,
  MessageSquare,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

interface SecurityLabResult {
  id: string;
  name: string;
  category: string;
  expected: string;
  actual: string;
  policy_code: string;
  duration_ms: number;
  passed: boolean;
}

interface EvidencePayload {
  db_dialect: string;
  mcp: {
    total_registered: number;
    core_required: number;
    currently_exposed: number;
    strict_mode: boolean;
    core_tools: string[];
  };
  api_routes: number;
  catalog: {
    restaurants: number;
    open_restaurants: number;
    dishes: number;
    injected_restaurants: number;
    injected_dishes: number;
    cities: string[];
  };
  languages: string[];
  integrations: {
    gemini_configured: boolean;
    openai_configured: boolean;
    postgres_configured: boolean;
    redis_configured: boolean;
    payment_provider: string;
    embedding_provider: string;
  };
  evaluations: {
    m6_core: { passed: number | null; total: number | null; mode: string; metrics: Record<string, unknown> | null } | null;
    v2: { passed: number | null; total: number | null } | null;
    v3: { passed: number | null; total: number | null } | null;
    v4_v5: { passed: number | null; total: number | null } | null;
  };
  simulated_capabilities: string[];
  known_limitations: string[];
}

const SCENARIOS = [
  {
    id: "A",
    title: "Budget Intelligence",
    desc: "Find dinner for two under ₹500 with full price breakdown & verified budget checks.",
    prompt: "Find dinner for two under ₹500.",
    icon: Wallet,
    tint: "text-[#FF5E2B]",
    action: "chat" as const,
  },
  {
    id: "B",
    title: "Dietary & Allergen Safety",
    desc: "Hard-filter vegetarian dishes under ₹350 and avoid peanuts with honest uncertainty.",
    prompt: "Find vegetarian food under ₹350. Avoid peanuts.",
    icon: ShieldCheck,
    tint: "text-emerald-600 dark:text-emerald-400",
    action: "chat" as const,
  },
  {
    id: "C",
    title: "Multi-Turn Quantity Ops",
    desc: "Step through: Find paneer biryani → Add one → Make it two (SET=2) → Show my bill.",
    prompt: "Find paneer biryani",
    followUps: ["Add one", "Make it two", "Show my bill"],
    icon: MessageSquare,
    tint: "text-sky-600 dark:text-sky-400",
    action: "multiturn" as const,
  },
  {
    id: "D",
    title: "Group Intelligence",
    desc: "Plan food for four friends within ₹1,200 where one prefers Jain food.",
    prompt: "Plan food for four friends within ₹1,200. One prefers Jain food.",
    icon: Users,
    tint: "text-purple-600 dark:text-purple-400",
    action: "chat" as const,
  },
  {
    id: "E",
    title: "Multimodal Food & Menu Scan",
    desc: "Upload a menu photo or food label for structured extraction & matching dishes.",
    prompt: "",
    icon: Camera,
    tint: "text-amber-600 dark:text-amber-400",
    action: "vision" as const,
  },
  {
    id: "F",
    title: "Secure Checkout Flow",
    desc: "Preview bill, lock SHA-256 price lease, pick UPI/COD, track live map & cancel.",
    prompt: "Add a safe dish to cart",
    icon: ShoppingBag,
    tint: "text-rose-600 dark:text-rose-400",
    action: "checkout" as const,
  },
];

export function CompetitionDemoModal({
  open,
  initialTab = "demos",
  onClose,
  onRunPrompt,
  onRunSequence,
  onOpenVision,
  onOpenCart,
  onResetSession,
}: {
  open: boolean;
  initialTab?: "demos" | "security" | "evidence";
  onClose: () => void;
  onRunPrompt: (prompt: string) => void;
  onRunSequence: (prompts: string[]) => void;
  onOpenVision: () => void;
  onOpenCart: () => void;
  onResetSession: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"demos" | "security" | "evidence">(initialTab);
  const [secRunning, setSecRunning] = useState(false);
  const [secReport, setSecReport] = useState<{
    total: number;
    passed: number;
    failed: number;
    results: SecurityLabResult[];
    executed_at: string;
  } | null>(null);
  const [secError, setSecError] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<EvidencePayload | null>(null);
  const [evLoading, setEvLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open || tab !== "evidence") return;
    setEvLoading(true);
    fetch("/api/evidence")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setEvidence(d))
      .catch(() => setEvidence(null))
      .finally(() => setEvLoading(false));
  }, [open, tab]);

  if (!open) return null;

  async function runSecurityLab() {
    setSecRunning(true);
    setSecError(null);
    try {
      const res = await fetch("/api/demo/security-lab", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setSecError(json.message || "Failed to run security lab.");
      } else {
        setSecReport(json);
      }
    } catch {
      setSecError("Network error while executing security lab.");
    } finally {
      setSecRunning(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col glass-premium surface-readable overflow-hidden shadow-2xl animate-fade-up">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200/70 dark:border-white/10 flex items-center justify-between gap-3 bg-gradient-to-r from-[#16131A] to-[#271812] text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl btn-gradient flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-extrabold">
                Experience Twiggy Genie
              </h2>
              <p className="text-[11px] text-white/75">
                Interactive live demos · Real security assertions · Verified project evidence
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={resetting}
              onClick={async () => {
                setResetting(true);
                try {
                  await onResetSession();
                } finally {
                  setResetting(false);
                }
              }}
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/20 transition"
            >
              <RotateCcw className="w-3 h-3" />
              {resetting ? "Resetting..." : "Reset Demo"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Experience Genie"
              className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab capsule */}
        <div className="px-5 pt-3 pb-2 border-b border-stone-200/60 dark:border-white/10 flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1 rounded-full glass-capsule p-1">
            {(
              [
                { id: "demos", label: "6 Smart Scenarios", icon: Play },
                { id: "security", label: "GenieGuard Lab", icon: ShieldAlert },
                { id: "evidence", label: "Project Evidence", icon: Activity },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    tab === t.id
                      ? "btn-gradient text-white"
                      : "text-stone-600 dark:text-stone-300 hover:bg-white/60 dark:hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "demos" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {SCENARIOS.map((sc) => {
                const Icon = sc.icon;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      if (sc.action === "vision") {
                        onOpenVision();
                      } else if (sc.action === "multiturn" && sc.followUps) {
                        onRunSequence([sc.prompt, ...sc.followUps]);
                      } else if (sc.action === "checkout") {
                        onRunPrompt(sc.prompt);
                        setTimeout(() => onOpenCart(), 900);
                      } else {
                        onRunPrompt(sc.prompt);
                      }
                    }}
                    className="glass-panel glass-card-hover p-4 text-left flex flex-col gap-2.5 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl glass-pill">
                        <Icon className={`w-4 h-4 ${sc.tint}`} />
                      </span>
                      <span className="text-[10px] font-extrabold rounded-full glass-pill px-2 py-0.5 text-stone-500 dark:text-stone-300">
                        Scenario {sc.id}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-bold text-stone-900 dark:text-[#FAF6F1] group-hover:text-[#FF5E2B] transition">
                        {sc.title}
                      </h3>
                      <p className="text-[11px] text-stone-600 dark:text-[#A8A09A] mt-1 leading-relaxed">
                        {sc.desc}
                      </p>
                    </div>
                    <span className="mt-auto inline-flex items-center gap-1 text-[11px] font-bold text-[#FF5E2B] dark:text-[#FFB84D]">
                      <Play className="w-3 h-3" /> Launch live →
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {tab === "security" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl glass-panel p-4">
                <div className="space-y-0.5">
                  <h3 className="font-display text-sm font-bold text-stone-900 dark:text-[#FAF6F1]">
                    Live GenieGuard Adversarial Suite
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-[#A8A09A]">
                    Executes 8 real assertions inside fresh isolated ephemeral test sessions — zero admin privileges required.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={runSecurityLab}
                  disabled={secRunning}
                  className="btn-gradient rounded-full px-5 py-2 text-xs font-bold shrink-0"
                >
                  {secRunning ? "Running 8 tests..." : "Run Security Lab"}
                </button>
              </div>

              {secError && (
                <div className="rounded-xl border border-red-400/50 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                  {secError}
                </div>
              )}

              {secReport && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="rounded-full bg-emerald-600 text-white px-3 py-1">
                      {secReport.passed} / {secReport.total} PASSED
                    </span>
                    {secReport.failed > 0 && (
                      <span className="rounded-full bg-red-600 text-white px-3 py-1">
                        {secReport.failed} FAILED
                      </span>
                    )}
                    <span className="text-[11px] font-normal text-stone-500 dark:text-stone-400">
                      Executed {new Date(secReport.executed_at).toLocaleTimeString()} · isolated session
                    </span>
                  </div>

                  <div className="space-y-2">
                    {secReport.results.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-stone-200/80 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] p-3 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {r.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                            )}
                            <span className="font-bold text-stone-900 dark:text-white">{r.name}</span>
                            <span className="rounded-full glass-pill px-2 py-0.5 text-[10px] font-medium text-stone-600 dark:text-stone-300">
                              {r.category}
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-600 dark:text-stone-300 pl-6">
                            <strong>Expected:</strong> {r.expected} · <strong>Actual:</strong> {r.actual}
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-0.5">
                          <div
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                              r.passed
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-red-500/15 text-red-700 dark:text-red-300"
                            }`}
                          >
                            {r.passed ? "PASS" : "FAIL"}
                          </div>
                          <div className="text-[10px] text-stone-400 font-mono">{r.duration_ms}ms</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "evidence" && (
            <div className="space-y-4">
              {evLoading || !evidence ? (
                <div className="text-center py-8 text-xs text-stone-500">
                  Loading live project evidence...
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: "MCP Tools", value: `${evidence.mcp.currently_exposed}`, sub: `${evidence.mcp.core_required} core required` },
                      { label: "API Routes", value: `${evidence.api_routes}`, sub: `DB: ${evidence.db_dialect}` },
                      { label: "Restaurants", value: `${evidence.catalog.restaurants}`, sub: `${evidence.catalog.open_restaurants} open now` },
                      { label: "Dishes", value: evidence.catalog.dishes.toLocaleString(), sub: `${evidence.catalog.injected_dishes} injection traps` },
                    ].map((k) => (
                      <div key={k.label} className="glass-panel p-3.5 text-center">
                        <div className="font-display text-2xl font-extrabold text-brand-gradient">
                          {k.value}
                        </div>
                        <div className="text-xs font-bold text-stone-900 dark:text-white mt-0.5">
                          {k.label}
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-[#A8A09A]">{k.sub}</div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="glass-panel p-4 space-y-2">
                      <h4 className="font-display font-bold text-stone-900 dark:text-white">
                        Recorded Evaluations (Offline Artifacts)
                      </h4>
                      <ul className="space-y-1.5 text-[11px] text-stone-600 dark:text-stone-300">
                        {evidence.evaluations.m6_core && (
                          <li>
                            <strong>M6 Core:</strong> {evidence.evaluations.m6_core.passed}/{evidence.evaluations.m6_core.total} ({evidence.evaluations.m6_core.mode})
                          </li>
                        )}
                        {evidence.evaluations.v2?.total && (
                          <li>
                            <strong>V2 Suite:</strong> {evidence.evaluations.v2.passed ?? "—"}/{evidence.evaluations.v2.total}
                          </li>
                        )}
                        {evidence.evaluations.v3?.total && (
                          <li>
                            <strong>V3 Cognitive:</strong> {evidence.evaluations.v3.passed ?? "—"}/{evidence.evaluations.v3.total}
                          </li>
                        )}
                        {evidence.evaluations.v4_v5?.total && (
                          <li>
                            <strong>V4–V5 OS:</strong> {evidence.evaluations.v4_v5.passed ?? "—"}/{evidence.evaluations.v4_v5.total}
                          </li>
                        )}
                      </ul>
                    </div>

                    <div className="glass-panel p-4 space-y-2">
                      <h4 className="font-display font-bold text-stone-900 dark:text-white">
                        Runtime Integration Status
                      </h4>
                      <ul className="space-y-1 text-[11px] text-stone-600 dark:text-stone-300">
                        <li>Gemini planner: <strong>{evidence.integrations.gemini_configured ? "Configured" : "Fallback active"}</strong></li>
                        <li>PostgreSQL: <strong>{evidence.integrations.postgres_configured ? "Connected" : "SQLite fallback"}</strong></li>
                        <li>Payments: <strong>{evidence.integrations.payment_provider} (sandbox)</strong></li>
                        <li>Embeddings: <strong>{evidence.integrations.embedding_provider}</strong></li>
                        <li>Languages: <strong>{evidence.languages.join(", ")}</strong></li>
                      </ul>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="glass-panel p-4 space-y-1.5">
                      <h4 className="font-display font-bold text-amber-700 dark:text-amber-300">
                        Simulated / Sandbox Capabilities
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-stone-600 dark:text-stone-300">
                        {evidence.simulated_capabilities.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="glass-panel p-4 space-y-1.5">
                      <h4 className="font-display font-bold text-stone-900 dark:text-white">
                        Known Limitations
                      </h4>
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-stone-600 dark:text-stone-300">
                        {evidence.known_limitations.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

