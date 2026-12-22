"use client";

import React, { useEffect, useState } from "react";
import { BarChart3, Bell, Brain, Download, Trash2 } from "lucide-react";

export function InsightsMemoryHub({
  token,
  onToast,
}: {
  token: string;
  onToast: (msg: string, tone: "ok" | "error") => void;
}) {
  const [analytics, setAnalytics] = useState<{
    monthly_budget_inr: number;
    monthly_spent_inr: number;
    weekly_spent_inr: number;
    daily_spent_inr: number;
    budget_utilization_pct: number;
    order_count: number;
    cancelled_count: number;
    average_order_value_inr: number;
    summary_text: string;
    top_dishes: Array<{ name: string; count: number; spent_inr: number }>;
  } | null>(null);

  const [prefs, setPrefs] = useState<{
    personalization_enabled: boolean;
    preferences: Array<{ id: string; pref_type: string; pref_key: string; pref_value: string; source: string }>;
  } | null>(null);
  const [newKey, setNewKey] = useState("biryani");
  const [newType, setNewType] = useState("CUISINE");

  const [notifs, setNotifs] = useState<{
    unread_count: number;
    subscriptions: Array<{ id: string; event_type: string; enabled: number }>;
    notifications: Array<{ id: string; title: string; body: string; is_read: number }>;
  } | null>(null);

  async function refreshAll() {
    const hdr = { Authorization: `Bearer ${token}` };
    const [aRes, pRes, nRes] = await Promise.all([
      fetch("/api/analytics", { headers: hdr }),
      fetch("/api/preferences", { headers: hdr }),
      fetch("/api/notifications", { headers: hdr }),
    ]);
    if (aRes.ok) setAnalytics(await aRes.json());
    if (pRes.ok) setPrefs(await pRes.json());
    if (nRes.ok) setNotifs(await nRes.json());
  }

  useEffect(() => {
    void refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function addPref() {
    if (!newKey.trim()) return;
    await fetch("/api/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pref_type: newType, pref_key: newKey.trim(), pref_value: newKey.trim(), source: "EXPLICIT" }),
    });
    setNewKey("");
    onToast("Preference saved (hard diet/allergen rules still override).", "ok");
    void refreshAll();
  }

  async function deletePref(id: string) {
    await fetch(`/api/preferences?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    void refreshAll();
  }

  async function clearAllPrefs() {
    await fetch("/api/preferences", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    onToast("All personalization memory cleared.", "ok");
    void refreshAll();
  }

  async function subscribeNotif(eventType: string) {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ event_type: eventType, enabled: true }),
    });
    onToast(`Subscribed to ${eventType} (in-app, quiet hours respected).`, "ok");
    void refreshAll();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Spending Analytics */}
      <div className="rounded-3xl glass-panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-brand-500" />
            Spending Analytics
          </h3>
          <a
            href="/api/analytics?format=csv"
            onClick={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/analytics?format=csv", { headers: { Authorization: `Bearer ${token}` } });
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "twiggy-spending.csv";
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </a>
        </div>
        {analytics && (
          <>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl surface-readable p-3">
                <div className="text-stone-500 dark:text-stone-400 text-[10px]">Monthly Spend</div>
                <div className="text-lg font-bold text-stone-900 dark:text-white">₹{analytics.monthly_spent_inr}</div>
              </div>
              <div className="rounded-xl surface-readable p-3">
                <div className="text-stone-500 dark:text-stone-400 text-[10px]">Avg Order Value</div>
                <div className="text-lg font-bold text-stone-900 dark:text-white">₹{analytics.average_order_value_inr}</div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-stone-600 dark:text-stone-300">
                <span>Budget Utilization</span>
                <span>{analytics.budget_utilization_pct}% of ₹{analytics.monthly_budget_inr}</span>
              </div>
              <div className="h-2.5 rounded-full bg-stone-200/80 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FF6B35] to-[#FF9F1C] transition-all"
                  style={{ width: `${Math.min(100, analytics.budget_utilization_pct)}%` }}
                />
              </div>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-300">{analytics.summary_text}</p>
          </>
        )}
      </div>

      {/* Personalization Memory */}
      <div className="rounded-3xl glass-panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0] flex items-center gap-2">
            <Brain className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            What Genie remembers about you
          </h3>
          <button
            onClick={clearAllPrefs}
            className="text-[11px] text-red-600 dark:text-red-400 hover:underline"
          >
            Clear All
          </button>
        </div>
        <div className="flex gap-1.5">
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value)}
            className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2 py-1.5 text-[11px] text-stone-800 dark:text-stone-100"
          >
            <option value="CUISINE" className="bg-white dark:bg-[#211916]">Cuisine</option>
            <option value="SPICE" className="bg-white dark:bg-[#211916]">Spice</option>
            <option value="DISLIKE" className="bg-white dark:bg-[#211916]">Dislike</option>
            <option value="BUDGET" className="bg-white dark:bg-[#211916]">Max ₹</option>
          </select>
          <input
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder="e.g. biryani / spicy"
            className="flex-1 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 text-xs text-stone-900 dark:text-white"
          />
          <button
            onClick={addPref}
            className="rounded-xl btn-gradient px-3 py-1.5 text-xs font-semibold text-white"
          >
            Save
          </button>
        </div>
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {prefs?.preferences.length === 0 ? (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">No stored preferences yet.</p>
          ) : (
            prefs?.preferences.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl surface-readable px-3 py-2 text-xs">
                <div>
                  <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mr-1.5">{p.pref_type}</span>
                  <span className="text-stone-900 dark:text-white">{p.pref_value}</span>
                  <span className="ml-1.5 text-[10px] text-stone-400">({p.source})</span>
                </div>
                <button onClick={() => deletePref(p.id)} className="text-stone-400 hover:text-red-500">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Proactive Notifications */}
      <div className="rounded-3xl glass-panel p-5 space-y-3">
        <h3 className="text-sm font-semibold text-stone-900 dark:text-[#FFF8F0] flex items-center gap-2">
          <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          Proactive Alerts ({notifs?.unread_count ?? 0} unread)
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {["BUDGET_THRESHOLD", "RESTAURANT_REOPEN", "ORDER_STATUS"].map((evt) => (
            <button
              key={evt}
              onClick={() => subscribeNotif(evt)}
              className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/75 dark:bg-white/5 hover:border-sky-400 px-2.5 py-1 text-[10px] font-semibold text-stone-700 dark:text-stone-200"
            >
              + {evt.replace("_", " ")}
            </button>
          ))}
        </div>
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {notifs?.notifications.length === 0 ? (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">Opt in above to receive deduplicated alerts (quiet hours 22:00–07:00 IST).</p>
          ) : (
            notifs?.notifications.map((n) => (
              <div key={n.id} className="rounded-xl surface-readable p-2.5 text-xs">
                <div className="font-semibold text-stone-900 dark:text-white">{n.title}</div>
                <div className="text-[11px] text-stone-600 dark:text-stone-300">{n.body}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

