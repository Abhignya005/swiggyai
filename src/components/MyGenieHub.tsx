"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Brain,
  Clock,
  Compass,
  Download,
  Eye,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { MemoryRecord, MemoryType, TasteProfile, UserConsentSettings } from "@/lib/cognitive/core/types";
import { getDishImage } from "@/lib/ui/food-images";

function TasteRadarSvg({ profile }: { profile: TasteProfile }) {
  const axes: Array<{ label: string; val: number }> = [
    { label: "Sweet", val: profile.sweetness },
    { label: "Spicy", val: profile.spiciness },
    { label: "Sour", val: profile.sourness },
    { label: "Salty", val: profile.saltiness },
    { label: "Crunch", val: profile.crunchiness },
    { label: "Creamy", val: profile.creaminess },
  ];
  const cx = 100;
  const cy = 100;
  const r = 72;
  const points = axes.map((a, i) => {
    const angle = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    const dist = r * Math.max(0.15, Math.min(1, a.val));
    return `${(cx + Math.cos(angle) * dist).toFixed(1)},${(cy + Math.sin(angle) * dist).toFixed(1)}`;
  });

  return (
    <svg viewBox="0 0 200 200" className="w-48 h-48 mx-auto">
      {[0.33, 0.66, 1].map((scale) => (
        <circle
          key={scale}
          cx={cx}
          cy={cy}
          r={r * scale}
          fill="none"
          stroke="currentColor"
          className="text-stone-300/60 dark:text-white/15"
          strokeDasharray="3 3"
        />
      ))}
      {axes.map((a, i) => {
        const angle = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
        const lx = cx + Math.cos(angle) * (r + 16);
        const ly = cy + Math.sin(angle) * (r + 16);
        return (
          <g key={a.label}>
            <line
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(angle) * r}
              y2={cy + Math.sin(angle) * r}
              stroke="currentColor"
              className="text-stone-300/60 dark:text-white/15"
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-stone-600 dark:fill-stone-300 text-[9px] font-semibold"
            >
              {a.label}
            </text>
          </g>
        );
      })}
      <polygon
        points={points.join(" ")}
        fill="rgba(255, 107, 53, 0.28)"
        stroke="#FF6B35"
        strokeWidth="2"
      />
    </svg>
  );
}

export function MyGenieHub({
  token,
  onToast,
}: {
  token: string;
  onToast: (msg: string, tone: "ok" | "error") => void;
}) {
  const [section, setSection] = useState<
    "taste" | "memory" | "routines" | "analytics" | "consent"
  >("taste");
  const [taste, setTaste] = useState<TasteProfile | null>(null);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [memQuery, setMemQuery] = useState("");
  const [memType, setMemType] = useState<MemoryType>("EPISODIC");
  const [memTitle, setMemTitle] = useState("");
  const [memContent, setMemContent] = useState("");
  const [consent, setConsent] = useState<UserConsentSettings | null>(null);
  const [routinesData, setRoutinesData] = useState<{
    routines: Array<{ id: string; label: string; meal_slot: string; typical_budget_inr: number; evidence_count: number; confidence: number }>;
    note: string;
  } | null>(null);
  const [discoverData, setDiscoverData] = useState<{
    mode: string;
    recommendations: Array<{ dish_id: string; name: string; restaurant_name: string; price_inr: number; category: string }>;
  } | null>(null);
  const [analytics, setAnalytics] = useState<{
    monthly_budget_inr: number;
    monthly_spent_inr: number;
    average_order_value_inr: number;
    budget_utilization_pct: number;
    summary_text: string;
  } | null>(null);

  async function refresh() {
    const hdr = { Authorization: `Bearer ${token}` };
    const [tRes, mRes, cRes, rRes, dRes, aRes] = await Promise.all([
      fetch("/api/cognitive/taste-profile", { headers: hdr }),
      fetch(`/api/cognitive/memory?q=${encodeURIComponent(memQuery)}`, { headers: hdr }),
      fetch("/api/cognitive/consent", { headers: hdr }),
      fetch("/api/cognitive/routines", { headers: hdr }),
      fetch("/api/discovery", { headers: hdr }),
      fetch("/api/analytics", { headers: hdr }),
    ]);
    if (tRes.ok) setTaste((await tRes.json()).profile);
    if (mRes.ok) setMemories((await mRes.json()).memories || []);
    if (cRes.ok) setConsent((await cRes.json()).consent);
    if (rRes.ok) setRoutinesData(await rRes.json());
    if (dRes.ok) setDiscoverData(await dRes.json());
    if (aRes.ok) setAnalytics(await aRes.json());
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function saveTastePatch(patch: Partial<TasteProfile>) {
    const res = await fetch("/api/cognitive/taste-profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setTaste((await res.json()).profile);
      onToast("Taste Twin updated (hard diet/allergen rules unchanged).", "ok");
    }
  }

  async function addMemory() {
    if (!memTitle.trim() || !memContent.trim()) return;
    const res = await fetch("/api/cognitive/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ memory_type: memType, title: memTitle, content: memContent }),
    });
    if (res.ok) {
      setMemTitle("");
      setMemContent("");
      onToast("Cognitive memory stored safely.", "ok");
      void refresh();
    } else {
      const err = await res.json();
      onToast(err.error || "Memory blocked by GenieGuard", "error");
    }
  }

  async function deleteMemory(id?: string) {
    await fetch(`/api/cognitive/memory${id ? `?id=${encodeURIComponent(id)}` : ""}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    onToast(id ? "Memory deleted." : "All active memories cleared.", "ok");
    void refresh();
  }

  async function toggleConsent(key: keyof Omit<UserConsentSettings, "user_id" | "updated_at">) {
    if (!consent) return;
    const res = await fetch("/api/cognitive/consent", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ [key]: !consent[key] }),
    });
    if (res.ok) {
      setConsent((await res.json()).consent);
      onToast("Privacy consent updated.", "ok");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { k: "taste", label: "GenieMind Taste Twin", icon: Sparkles },
          { k: "memory", label: "Memory Palace (6 Types)", icon: Brain },
          { k: "routines", label: "Routines & Curiosity", icon: Compass },
          { k: "analytics", label: "Spending Analytics", icon: BarChart3 },
          { k: "consent", label: "Privacy & Consent", icon: Lock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              onClick={() => setSection(t.k as typeof section)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold border transition ${
                section === t.k
                  ? "btn-gradient text-white border-transparent shadow-md"
                  : "glass-panel text-stone-700 dark:text-stone-200 hover:border-brand-400"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${section === t.k ? "text-white" : "text-brand-500"}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {section === "taste" && taste && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-3xl glass-panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0]">
                Digital Taste Twin (v{taste.version})
              </h3>
              <button
                onClick={async () => {
                  const res = await fetch("/api/cognitive/taste-profile", {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  if (res.ok) {
                    setTaste((await res.json()).profile);
                    onToast("Taste Twin reset.", "ok");
                  }
                }}
                className="text-[11px] text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Reset
              </button>
            </div>
            <TasteRadarSvg profile={taste} />
            <div className="text-[11px] text-stone-500 dark:text-stone-400 text-center">
              Confidence: {(taste.confidence * 100).toFixed(0)}% • Comfort Budget: ₹{taste.budget_comfort_inr}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl glass-panel p-5 space-y-4">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0]">
              Adjust Soft Preferences (Never Overrides Diet/Allergens)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(
                [
                  ["spiciness", "Spiciness"],
                  ["sweetness", "Sweetness"],
                  ["creaminess", "Creaminess"],
                  ["crunchiness", "Crunchiness"],
                  ["familiarity_vs_novelty", "Familiarity ↔ Novelty"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="rounded-xl surface-readable p-3 space-y-1">
                  <div className="flex justify-between font-medium">
                    <span>{label}</span>
                    <span className="font-mono">{Math.round(taste[key] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(taste[key] * 100)}
                    onChange={(e) =>
                      void saveTastePatch({ [key]: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-[#FF6B35]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === "memory" && (
        <div className="rounded-3xl glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0]">
              Human-Inspired Memory Palace ({memories.length} records)
            </h3>
            <button
              onClick={() => void deleteMemory()}
              className="text-xs text-red-600 dark:text-red-400 hover:underline"
            >
              Clear All Memories
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <select
              value={memType}
              onChange={(e) => setMemType(e.target.value as MemoryType)}
              className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs"
            >
              <option value="EPISODIC">EPISODIC (Experience)</option>
              <option value="SEMANTIC">SEMANTIC (Fact)</option>
              <option value="PROCEDURAL">PROCEDURAL (Routine)</option>
              <option value="NEGATIVE">NEGATIVE (Dislike)</option>
              <option value="PROSPECTIVE">PROSPECTIVE (Reminder)</option>
            </select>
            <input
              value={memTitle}
              onChange={(e) => setMemTitle(e.target.value)}
              placeholder="Title (e.g. Friday Paneer Dinner)"
              className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs"
            />
            <input
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              placeholder="Details..."
              className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs"
            />
            <button
              onClick={() => void addMemory()}
              className="inline-flex items-center justify-center gap-1 rounded-xl btn-gradient px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="w-3.5 h-3.5" /> Store Memory
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={memQuery}
              onChange={(e) => setMemQuery(e.target.value)}
              placeholder="Semantic search memories..."
              className="flex-1 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs"
            />
            <button
              onClick={() => void refresh()}
              className="rounded-xl border border-stone-200 dark:border-white/15 px-3 py-2 text-xs font-semibold"
            >
              Search
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {memories.map((m) => (
              <div key={m.id} className="rounded-xl surface-readable p-3 flex justify-between gap-2 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-500/15 text-brand-700 dark:text-amber-300">
                      {m.memory_type}
                    </span>
                    <span className="font-semibold truncate">{m.title}</span>
                  </div>
                  <p className="text-stone-600 dark:text-stone-300">{m.content}</p>
                </div>
                <button onClick={() => void deleteMemory(m.id)} className="text-stone-400 hover:text-red-500 shrink-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "routines" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-3xl glass-panel p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-500" /> GeniePredict Routines
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">{routinesData?.note}</p>
            <div className="space-y-2">
              {routinesData?.routines.map((r) => (
                <div key={r.id} className="rounded-xl surface-readable p-3 text-xs flex justify-between">
                  <div>
                    <div className="font-semibold">{r.label}</div>
                    <div className="text-[11px] text-stone-500">{r.meal_slot} • Evidence: {r.evidence_count}</div>
                  </div>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    ₹{r.typical_budget_inr}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl glass-panel p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Eye className="w-4 h-4 text-brand-500" /> GenieDiscover ({discoverData?.mode})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {discoverData?.recommendations.slice(0, 4).map((d) => (
                <div key={d.dish_id} className="rounded-xl surface-readable overflow-hidden text-xs">
                  <img
                    src={getDishImage(d.name, d.category)}
                    alt={d.name}
                    className="h-20 w-full object-cover"
                  />
                  <div className="p-2.5">
                    <div className="font-semibold truncate">{d.name}</div>
                    <div className="text-[11px] text-stone-500 truncate">{d.restaurant_name} • ₹{d.price_inr}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === "analytics" && analytics && (
        <div className="rounded-3xl glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Spending Analytics</h3>
            <button
              onClick={async () => {
                const res = await fetch("/api/analytics?format=csv", {
                  headers: { Authorization: `Bearer ${token}` },
                });
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "twiggy-spending.csv";
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-amber-400"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl surface-readable p-3">
              <div className="text-stone-500">Monthly Spend</div>
              <div className="text-lg font-bold">₹{analytics.monthly_spent_inr}</div>
            </div>
            <div className="rounded-xl surface-readable p-3">
              <div className="text-stone-500">Avg Order</div>
              <div className="text-lg font-bold">₹{analytics.average_order_value_inr}</div>
            </div>
            <div className="rounded-xl surface-readable p-3">
              <div className="text-stone-500">Budget Used</div>
              <div className="text-lg font-bold">{analytics.budget_utilization_pct}%</div>
            </div>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-300">{analytics.summary_text}</p>
        </div>
      )}

      {section === "consent" && consent && (
        <div className="rounded-3xl glass-panel p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Granular Consent & Privacy Controls
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {(
              [
                ["taste_learning", "Taste Twin Learning"],
                ["episodic_memory", "Episodic & Semantic Memory"],
                ["contextual_recommendations", "Contextual Ranking"],
                ["weather_context", "Weather Signal"],
                ["mood_awareness", "Expressed Mood Awareness"],
                ["image_retention", "Image Retention"],
                ["pantry_history", "Pantry History"],
                ["routine_recognition", "Routine Recognition"],
                ["proactive_suggestions", "Proactive Alerts"],
                ["feedback_learning", "Feedback Learning"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => void toggleConsent(key)}
                className="rounded-xl surface-readable p-3 flex items-center justify-between text-left"
              >
                <span className="font-medium">{label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    consent[key]
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-stone-200 text-stone-600 dark:bg-white/10 dark:text-stone-400"
                  }`}
                >
                  {consent[key] ? "ON" : "OFF"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
