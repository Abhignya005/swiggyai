"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Camera,
  ChevronDown,
  CloudRain,
  Compass,
  Home,
  MessageSquare,
  Mic,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Truck,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ALL_DIET_PREFERENCES,
  ALL_WEATHER_CONDITIONS,
  type CartView,
  type DietPreference,
  type OrderRecord,
  type ToolTraceEvent,
  type UserProfile,
  type WeatherCondition,
} from "@/lib/types";
import { CartDrawer } from "./CartDrawer";
import { CompetitionDemoModal } from "./CompetitionDemoModal";
import { GenieRecommendationCards } from "./GenieRecommendationCards";
import { HomeHero } from "./HomeHero";
import { MarkdownText } from "./MarkdownText";
import { McpConsole } from "./McpConsole";
import { MealStudioHub } from "./MealStudioHub";
import { MyGenieHub } from "./MyGenieHub";
import { OpsAdminHub } from "./OpsAdminHub";
import { VisionModal } from "./VisionModal";
import { BrandLogo, GenieAvatar } from "./ui/BrandMark";
import { BrainGamesModal } from "./BrainGamesModal";
import { EmptyState, ThemeToggle } from "./ui/Glass";
import { OrderTrackerCard } from "./OrderTrackerCard";
import { RestaurantExplorer } from "./RestaurantExplorer";

import type {
  DecisionMode,
  SmartRecommendationCard,
} from "@/lib/chat/recommendations";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
  traces?: ToolTraceEvent[];
  recommendations?: SmartRecommendationCard[];
  orderId?: string;
}

const DECISION_MODES: Array<{ id: DecisionMode; label: string }> = [
  { id: "balanced", label: "Balanced" },
  { id: "lowest_price", label: "Lowest Total" },
  { id: "fastest", label: "Fastest ETA" },
  { id: "highest_rated", label: "Top Rated" },
  { id: "variety", label: "Variety" },
  { id: "preference_match", label: "My Match" },
];

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searched restaurants",
  get_menu: "Checked menu",
  add_to_cart: "Updated cart",
  view_cart: "Viewed cart",
  preview_order: "Prepared preview",
  place_order: "Placed order",
  track_order: "Checked order status",
  cancel_order: "Cancelled order",
};

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/[#>*_~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const QUICK_PROMPTS = [
  "Show me Jain paneer in Bengaluru",
  "It's raining, find quick biryani",
  "Vegetarian dinner under ₹300",
  "Preview my order",
  "Track my order",
];

function formatLabel(raw: string): string {
  return raw
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

type TabKey = "home" | "chat" | "intelligence" | "explore" | "insights" | "orders" | "manage";

export function GenieWorkspace() {
  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [weather, setWeather] = useState<WeatherCondition>("CLEAR");
  const [tab, setTab] = useState<TabKey>("home");
  const [manageView, setManageView] = useState<"ops" | "tools">("ops");
  const [explorePreset, setExplorePreset] = useState<{ query?: string; diet?: string }>({});
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    setDarkMode(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      window.localStorage.setItem("tg_theme", next ? "dark" : "light");
      return next;
    });
  }

  const [cartOpen, setCartOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<"prefs" | "account">("prefs");
  const [allergenInput, setAllergenInput] = useState("");
  const [cityInput, setCityInput] = useState("");
  const [addressInput, setAddressInput] = useState("");
  const [budgetInput, setBudgetInput] = useState("6000");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [visionOpen, setVisionOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoModalTab, setDemoModalTab] = useState<"demos" | "security" | "evidence">("demos");
  const [decisionMode, setDecisionMode] = useState<DecisionMode>("balanced");
  const [chatStage, setChatStage] = useState<string>("");
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN" | "te-IN">("en-IN");
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hi! I'm **Genie**, your food companion.\n\nTell me what you're craving, your budget, or how many people you're ordering for. I'll find dishes that fit your diet and allergies, help you build a cart, and track your order.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [suggestedActions, setSuggestedActions] = useState<string[]>(QUICK_PROMPTS.slice(0, 4));
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  function showToast(msg: string, tone: "ok" | "error") {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  }

  // Bootstrap isolated user session on mount
  useEffect(() => {
    const savedToken = window.localStorage.getItem("twiggy_genie_token");
    if (savedToken) {
      void loadSession(savedToken).then((ok) => {
        if (!ok) void mintFreshEvalToken();
      });
    } else {
      void mintFreshEvalToken();
    }
    void fetch("/api/weather")
      .then((r) => r.json())
      .then((d) => d.condition && setWeather(d.condition))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function loadSession(bearer: string): Promise<boolean> {
    const [pRes, cRes, oRes] = await Promise.all([
      fetch("/api/profile", { headers: { Authorization: `Bearer ${bearer}` } }),
      fetch("/api/cart", { headers: { Authorization: `Bearer ${bearer}` } }),
      fetch("/api/orders", { headers: { Authorization: `Bearer ${bearer}` } }),
    ]);
    if (!pRes.ok) return false;
    const pJson = await pRes.json();
    setToken(bearer);
    setUser(pJson.user);
    if (cRes.ok) setCart(await cRes.json());
    if (oRes.ok) {
      const oJson = await oRes.json();
      setOrders(oJson.orders || []);
      if (oJson.orders?.[0]) setActiveOrderId(oJson.orders[0].id);
    }
    window.localStorage.setItem("twiggy_genie_token", bearer);
    return true;
  }

  async function mintFreshEvalToken(overrides?: {
    diet?: DietPreference;
    allergens?: string[];
    city?: string;
    name?: string;
  }) {
    const res = await fetch("/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: overrides?.name || "Guest",
        diet: overrides?.diet || "JAIN",
        allergens: overrides?.allergens || ["PEANUTS"],
        city: overrides?.city || "Bengaluru",
        label: "web-app",
      }),
    });
    if (!res.ok) return;
    const data = await res.json();
    setToken(data.token);
    setUser(data.user);
    setOrders([]);
    setActiveOrderId(null);
    window.localStorage.setItem("twiggy_genie_token", data.token);
    const cRes = await fetch("/api/cart", {
      headers: { Authorization: `Bearer ${data.token}` },
    });
    if (cRes.ok) setCart(await cRes.json());
  }

  useEffect(() => {
    if (user?.default_city) setCityInput(user.default_city);
    if (user) {
      setAddressInput(user.delivery_address || "");
      setBudgetInput(String(user.monthly_budget_inr || 6000));
    }
  }, [user?.default_city, user?.delivery_address, user?.monthly_budget_inr, user]);

  function speakText(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showToast("Voice playback is not supported in this browser.", "error");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const cleaned = stripMarkdownForSpeech(text);
      if (!cleaned) return;
      const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 600));
      utter.lang = voiceLang;
      utter.rate = 1;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore browser speech synthesis failures
    }
  }

  async function handleAccountSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const endpoint = authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const body =
        authMode === "signup"
          ? {
              name: authName.trim() || undefined,
              email: authEmail.trim(),
              password: authPassword,
              diet: user?.diet_preference,
              allergens: user?.allergens,
              city: user?.default_city,
              address: addressInput.trim() || undefined,
              budget: Number(budgetInput) || undefined,
            }
          : { email: authEmail.trim(), password: authPassword };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.message || "Authentication failed.", "error");
        return;
      }
      setAuthPassword("");
      await loadSession(json.token);
      setProfileTab("prefs");
      showToast(
        authMode === "signup" ? "Account created and signed in!" : "Welcome back! Cart & orders loaded.",
        "ok"
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function updatePolicy(patch: {
    diet_preference?: DietPreference;
    allergens?: string[];
    default_city?: string;
    delivery_address?: string | null;
    monthly_budget_inr?: number;
  }) {
    if (!token) return;
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const json = await res.json();
      setUser(json.user);
      const cRes = await fetch("/api/cart", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (cRes.ok) setCart(await cRes.json());
      showToast("Food preferences updated.", "ok");
    }
  }

  async function changeWeather(condition: WeatherCondition) {
    setWeather(condition);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch("/api/weather", {
      method: "POST",
      headers,
      body: JSON.stringify({ condition }),
    });
    if (res.ok && token) {
      const cRes = await fetch("/api/cart", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (cRes.ok) setCart(await cRes.json());
      showToast(`Delivery weather updated to ${formatLabel(condition)}`, "ok");
    }
  }

  async function sendMessage(textOverride?: string) {
    const content = (textOverride ?? input).trim();
    if (!content || sending || !token) return;
    setInput("");
    setSending(true);
    setTab("chat");

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content,
    };
    const asstId = `a_${Date.now() + 1}`;
    const asstPlaceholder: ChatMessage = {
      id: asstId,
      role: "assistant",
      content: "",
      streaming: true,
    };

    setMessages((prev) => [...prev, userMsg, asstPlaceholder]);

    try {
      let res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: content,
          active_order_id: activeOrderId,
          decision_mode: decisionMode,
        }),
      });

      // Handle expired eval token seamlessly (e.g. tab left idle >1h)
      if (res.status === 401) {
        await mintFreshEvalToken({
          diet: user?.diet_preference,
          allergens: user?.allergens,
          city: user?.default_city,
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === asstId
              ? {
                  ...m,
                  content:
                    "Your session timed out, so I refreshed it while keeping your food preferences. Please send your message again!",
                  streaming: false,
                }
              : m
          )
        );
        return;
      }

      if (!res.ok || !res.body) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === asstId
              ? { ...m, content: "Something went wrong. Please try again.", streaming: false }
              : m
          )
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      let streamedReply = "";
      let placedOrderInTurn: string | null = null;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const eventMatch = frame.match(/^event:\s*(.+)$/m);
          const dataMatch = frame.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const evtName = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (evtName === "status") {
            setChatStage(String(payload.message || "Understanding your request..."));
          } else if (evtName === "trace") {
            const traceEvt = payload as ToolTraceEvent;
            setChatStage(
              traceEvt.tool === "search_restaurants"
                ? "Finding suitable meals..."
                : traceEvt.tool === "get_menu"
                  ? "Checking your preferences & menu safety..."
                  : traceEvt.tool === "view_cart"
                    ? "Reviewing your cart..."
                    : "Comparing available options..."
            );
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstId ? { ...m, traces: [...(m.traces || []), traceEvt] } : m
              )
            );
          } else if (evtName === "recommendations") {
            const cards = (payload || []) as SmartRecommendationCard[];
            setMessages((prev) =>
              prev.map((m) => (m.id === asstId ? { ...m, recommendations: cards } : m))
            );
          } else if (evtName === "token") {
            const delta = String(payload.delta || "");
            streamedReply += delta;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstId ? { ...m, content: m.content + delta } : m
              )
            );
          } else if (evtName === "cart") {
            setCart(payload as CartView);
          } else if (evtName === "done") {
            if (payload.weather_condition) setWeather(payload.weather_condition);
            if (payload.suggested_actions) setSuggestedActions(payload.suggested_actions);
            if (payload.active_order_id) {
              if (payload.active_order_id !== activeOrderId) {
                placedOrderInTurn = String(payload.active_order_id);
              }
              setActiveOrderId(payload.active_order_id);
              const oRes = await fetch("/api/orders", {
                headers: { Authorization: `Bearer ${token}` },
              });
              if (oRes.ok) {
                const oj = await oRes.json();
                setOrders(oj.orders || []);
              }
            }
          } else if (evtName === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === asstId
                  ? { ...m, content: `Error: ${payload.message}`, streaming: false }
                  : m
              )
            );
          }
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === asstId
            ? { ...m, streaming: false, ...(placedOrderInTurn ? { orderId: placedOrderInTurn } : {}) }
            : m
        )
      );
      if (ttsEnabled && streamedReply.trim()) {
        speakText(streamedReply);
      }
    } finally {
      setSending(false);
      setChatStage("");
    }
  }

  async function runDemoSequence(prompts: string[]) {
    setTab("chat");
    for (const p of prompts) {
      await sendMessage(p);
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  async function handleAddRecommendation(card: SmartRecommendationCard) {
    if (!token) return;
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dish_id: card.dish_id, quantity: 1, replace_cart: true }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.message || "Blocked by your dietary/allergy settings.", "error");
      return;
    }
    setCart(json.cart);
    showToast(`Added ${card.dish_name} (₹${card.price_inr}) to cart`, "ok");
  }

  function triggerVoiceInput() {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      showToast("Voice input not supported in this browser — use text input.", "error");
      return;
    }
    const rec = new SR();
    rec.lang = voiceLang;
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput(transcript);
        showToast("Voice captured — review text before sending.", "ok");
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  function handleOrderPlaced(order: OrderRecord) {
    setOrders((prev) => [order, ...prev]);
    setActiveOrderId(order.id);
    setTab("orders");
    showToast("Order placed! Tracking live updates.", "ok");
  }

  return (
    <div className="min-h-screen flex flex-col pb-24 lg:pb-6">
      {/* Single-Row Floating Obsidian Liquid Glass Dock */}
      <header className="sticky top-3 z-30 mx-2 sm:mx-4 xl:mx-auto xl:w-full xl:max-w-[1320px] rounded-full glass-nav transition-colors">
        <div className="px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          {/* Left: Compact Brand */}
          <button
            type="button"
            onClick={() => setTab("home")}
            className="text-left focus:outline-none rounded-full pl-1 pr-2 hover:opacity-90 transition shrink-0"
          >
            <BrandLogo />
          </button>

          {/* Center: Unified Frosted Tab Capsule (Desktop) */}
          <nav
            aria-label="Primary"
            className="hidden xl:flex items-center gap-0.5 rounded-full glass-capsule p-1"
          >
            {(
              [
                { key: "home", label: "Home", icon: Home },
                { key: "chat", label: "Ask Genie", icon: MessageSquare },
                { key: "intelligence", label: "Studio", icon: Sparkles },
                { key: "explore", label: "Explore", icon: Compass },
                { key: "insights", label: "My Genie", icon: BarChart3 },
                {
                  key: "orders",
                  label: orders.length ? `Orders (${orders.length})` : "Orders",
                  icon: Truck,
                },
                { key: "manage", label: "Manage", icon: Settings },
              ] as Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? "btn-gradient text-white"
                      : "text-stone-600 dark:text-stone-300 hover:bg-white/60 dark:hover:bg-white/10 hover:text-stone-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Sleek Utility Pills */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden md:flex items-center gap-1 rounded-full glass-pill px-2.5 py-1.5 text-xs">
              {weather === "CLEAR" ? (
                <Sun className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <CloudRain className="w-3.5 h-3.5 text-sky-500" />
              )}
              <select
                value={weather}
                onChange={(e) => changeWeather(e.target.value as WeatherCondition)}
                className="bg-transparent text-[11px] font-medium text-stone-700 dark:text-stone-200 focus:outline-none cursor-pointer"
                title="Weather"
              >
                {ALL_WEATHER_CONDITIONS.map((w) => (
                  <option key={w} value={w} className="bg-white dark:bg-[#141114]">
                    {formatLabel(w)}
                  </option>
                ))}
              </select>
            </div>

            {user && (
              <button
                onClick={() => setProfileOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full glass-pill hover:border-[#FF5E2B]/50 px-2.5 py-1.5 text-xs transition"
                title="Food Preferences & Account"
              >
                <Shield className="w-3.5 h-3.5 text-emerald-500" />
                <span className="font-semibold text-stone-800 dark:text-stone-100">
                  {formatLabel(user.diet_preference)}
                </span>
                {user.allergens.length > 0 && (
                  <span className="hidden sm:inline rounded-full bg-red-500/20 px-1.5 py-0.2 text-[10px] font-bold text-red-700 dark:text-red-300">
                    -{user.allergens.length}
                  </span>
                )}
                <SlidersHorizontal className="w-3 h-3 text-stone-400" />
              </button>
            )}

            <ThemeToggle dark={darkMode} onToggle={toggleTheme} />

            <button
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-full btn-gradient px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cart</span>
              {cart && cart.item_count > 0 && (
                <span className="ml-0.5 rounded-full bg-black/75 px-1.5 text-[10px] font-bold text-amber-300">
                  {cart.item_count}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tablet/Medium Tab Row (hidden on xl where single dock fits) */}
        <div className="xl:hidden px-3 pb-2 flex items-center gap-1 overflow-x-auto border-t border-white/40 dark:border-white/10 pt-1.5">
          {(
            [
              { key: "home", label: "Home", icon: Home },
              { key: "chat", label: "Ask Genie", icon: MessageSquare },
              { key: "intelligence", label: "Studio", icon: Sparkles },
              { key: "explore", label: "Explore", icon: Compass },
              { key: "insights", label: "My Genie", icon: BarChart3 },
              {
                key: "orders",
                label: orders.length ? `Orders (${orders.length})` : "Orders",
                icon: Truck,
              },
              { key: "manage", label: "Manage", icon: Settings },
            ] as Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition whitespace-nowrap ${
                  active
                    ? "btn-gradient text-white"
                    : "text-stone-600 dark:text-stone-300 hover:bg-white/50 dark:hover:bg-white/10"
                }`}
              >
                <Icon className="w-3 h-3" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`rounded-xl px-4 py-3 text-xs font-medium shadow-xl border flex items-center gap-2 ${
              toast.tone === "error"
                ? "bg-red-950 text-red-100 border-red-700"
                : "bg-slate-900 text-emerald-100 border-emerald-700"
            }`}
          >
            {toast.tone === "error" ? (
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-5">
        {tab === "home" && (
          <HomeHero
            token={token}
            city={user?.default_city || "Bengaluru"}
            searchValue={input}
            onSearchChange={setInput}
            onAskGenie={(prompt) => {
              setTab("chat");
              if (prompt?.trim()) void sendMessage(prompt);
            }}
            onExplore={(preset) => {
              setExplorePreset(preset || {});
              setTab("explore");
            }}
            onOpenStudio={() => setTab("intelligence")}
            onOpenLocation={() => setProfileOpen(true)}
            onOpenDemo={(t = "demos") => {
              setDemoModalTab(t);
              setDemoModalOpen(true);
            }}
            onOpenGames={() => setGamesOpen(true)}
            onVoiceClick={triggerVoiceInput}
            listening={listening}
            onSelectCategory={(cat) => {
              setExplorePreset({
                query: cat.filterQuery,
                diet: cat.filterDiet || "",
              });
              setTab("explore");
            }}
            activeDietLabel={formatLabel(user?.diet_preference || "JAIN")}
            weatherLabel={formatLabel(weather)}
            restaurantCount={120}
            dishCount={3000}
          />
        )}

        {tab === "chat" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Conversational Chat */}
            <section className="lg:col-span-8 flex flex-col rounded-3xl glass-premium overflow-hidden h-[calc(100vh-11rem)] min-h-[540px]">
              {/* Concierge Header */}
              <div className="px-5 py-3.5 border-b border-stone-200/60 dark:border-white/10 flex items-center justify-between gap-3 bg-white/40 dark:bg-white/[0.03]">
                <div className="flex items-center gap-3">
                  <GenieAvatar size={36} active={sending} />
                  <div>
                    <div className="font-display text-sm font-extrabold text-stone-900 dark:text-[#FAF6F1] flex items-center gap-2">
                      Genie Food Concierge
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse-dot" />
                        Online
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-[#A8A09A]">
                      {user ? `${formatLabel(user.diet_preference)} · ${user.default_city}` : "Safe ordering mode"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDemoModalTab("demos");
                    setDemoModalOpen(true);
                  }}
                  className="rounded-full glass-pill px-3 py-1.5 text-[11px] font-semibold text-[#FF5E2B] dark:text-[#FFB84D] hover:border-[#FF5E2B]/50 transition"
                >
                  Demos
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMessages([
                      {
                        id: `welcome_${Date.now()}`,
                        role: "assistant",
                        content:
                          "Fresh chat started! Tell me what you're craving, your budget, or how many people you're ordering for.",
                      },
                    ]);
                  }}
                  className="rounded-full glass-pill px-3 py-1.5 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/50 transition"
                >
                  New chat
                </button>
              </div>
              {/* Smart Decision Mode Selector */}
              <div className="px-4 py-2 border-b border-stone-200/50 dark:border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-white/25 dark:bg-white/[0.015]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 shrink-0 pr-1">
                  Rank by
                </span>
                {DECISION_MODES.map((dm) => (
                  <button
                    key={dm.id}
                    type="button"
                    onClick={() => setDecisionMode(dm.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                      decisionMode === dm.id
                        ? "btn-gradient text-white"
                        : "glass-pill text-stone-600 dark:text-stone-300 hover:border-[#FF5E2B]/50"
                    }`}
                  >
                    {dm.label}
                  </button>
                ))}
              </div>
              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex gap-3 animate-fade-up ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {m.role === "assistant" && (
                      <div className="mt-0.5 shrink-0">
                        <GenieAvatar size={34} active={Boolean(m.streaming)} />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                        m.role === "user"
                          ? "btn-gradient text-white text-sm shadow-md"
                          : "surface-readable text-stone-800 dark:text-stone-100 shadow-sm space-y-2.5"
                      }`}
                    >
                      {m.role === "user" ? (
                        <p>{m.content}</p>
                      ) : (
                        <>
                          <MarkdownText content={m.content || (m.streaming ? chatStage || "Finding the best options..." : "")} />

                          {!m.streaming && m.recommendations && m.recommendations.length > 0 && (
                            <GenieRecommendationCards
                              cards={m.recommendations}
                              onAddToCart={handleAddRecommendation}
                              onViewRestaurant={(name) => {
                                setExplorePreset({ query: name });
                                setTab("explore");
                              }}
                            />
                          )}

                          {/* Compact readable activity steps + read-aloud button */}
                          {!m.streaming && (m.traces?.length || m.content) && (
                            <div className="pt-1.5 border-t border-stone-200/60 dark:border-white/10 flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                              {m.traces && m.traces.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTraceIds((prev) => ({
                                      ...prev,
                                      [m.id]: !prev[m.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-stone-200/80 dark:border-white/15 px-2 py-0.5 hover:border-[#FF6B35]/60 hover:text-stone-800 dark:hover:text-stone-100 transition"
                                >
                                  <span>{m.traces.length} {m.traces.length === 1 ? "step" : "steps"}</span>
                                  <ChevronDown
                                    className={`w-3 h-3 transition-transform ${
                                      expandedTraceIds[m.id] ? "rotate-180" : ""
                                    }`}
                                  />
                                </button>
                              )}
                              {m.content && (
                                <button
                                  type="button"
                                  onClick={() => speakText(m.content)}
                                  aria-label="Read reply aloud"
                                  className="inline-flex items-center gap-1 rounded-full border border-stone-200/80 dark:border-white/15 px-2 py-0.5 hover:border-[#FF6B35]/60 hover:text-stone-800 dark:hover:text-stone-100 transition"
                                >
                                  <Volume2 className="w-3 h-3" />
                                  <span>Listen</span>
                                </button>
                              )}
                            </div>
                          )}

                          {m.traces && expandedTraceIds[m.id] && (
                            <ul className="space-y-1 rounded-xl bg-stone-100/80 dark:bg-white/5 px-3 py-2 text-[11px]">
                              {m.traces.map((tr) => (
                                <li key={tr.id} className="flex items-start gap-2">
                                  <span className={tr.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}>
                                    {tr.ok ? "✓" : "✕"}
                                  </span>
                                  <span className="text-stone-700 dark:text-stone-200">
                                    <strong>{TOOL_LABELS[tr.tool] || formatLabel(tr.tool)}</strong>
                                    {tr.summary ? ` — ${tr.summary}` : ""}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {m.orderId && token && (
                            <div className="pt-2">
                              <OrderTrackerCard
                                orderId={m.orderId}
                                token={token}
                                onCancelled={(updated) =>
                                  setOrders((prev) =>
                                    prev.map((o) => (o.id === updated.id ? updated : o))
                                  )
                                }
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Suggestions */}
              <div className="px-4 py-2 border-t border-stone-200/50 dark:border-white/10 bg-white/30 dark:bg-white/[0.02] flex gap-1.5 overflow-x-auto no-scrollbar">
                {suggestedActions.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => sendMessage(prompt)}
                    disabled={sending}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full glass-pill px-3 py-1 text-[11px] font-medium text-stone-700 dark:text-stone-200 hover:border-[#FF5E2B]/60 hover:text-[#FF5E2B] dark:hover:text-[#FFB84D] transition"
                  >
                    <Sparkles className="w-3 h-3 text-[#FF5E2B]" />
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Liquid-Glass Chat Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="p-3 border-t border-stone-200/60 dark:border-white/10 bg-white/55 dark:bg-white/[0.04] backdrop-blur-xl flex items-center gap-2"
              >
                <select
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as "en-IN" | "hi-IN" | "te-IN")}
                  aria-label="Voice language"
                  className="hidden sm:block rounded-full glass-pill px-2.5 py-2 text-[11px] font-semibold text-stone-700 dark:text-stone-200 focus:outline-none"
                >
                  <option value="en-IN" className="bg-white dark:bg-[#141114]">EN</option>
                  <option value="hi-IN" className="bg-white dark:bg-[#141114]">HI</option>
                  <option value="te-IN" className="bg-white dark:bg-[#141114]">TE</option>
                </select>
                <button
                  type="button"
                  onClick={() => setVisionOpen(true)}
                  title="Upload food photo or menu"
                  aria-label="Upload food photo or menu"
                  className="h-9 w-9 rounded-full glass-pill flex items-center justify-center text-stone-600 dark:text-stone-300 hover:text-[#FF5E2B] transition shrink-0"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={triggerVoiceInput}
                  title="Speak your order"
                  aria-label="Voice input"
                  className={`h-9 w-9 rounded-full flex items-center justify-center transition shrink-0 ${
                    listening
                      ? "bg-red-600 text-white animate-pulse"
                      : "glass-pill text-stone-600 dark:text-stone-300 hover:text-[#FF5E2B]"
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !ttsEnabled;
                    setTtsEnabled(next);
                    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                      window.speechSynthesis.cancel();
                    }
                    showToast(next ? "Voice replies enabled." : "Voice replies muted.", "ok");
                  }}
                  title={ttsEnabled ? "Mute voice replies" : "Read Genie replies aloud"}
                  aria-label="Toggle voice replies"
                  className={`h-9 w-9 rounded-full flex items-center justify-center transition shrink-0 ${
                    ttsEnabled
                      ? "bg-emerald-600 text-white"
                      : "glass-pill text-stone-600 dark:text-stone-300 hover:text-[#FF5E2B]"
                  }`}
                >
                  {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask in English, Hindi, Hinglish, or Telugu..."
                  className="flex-1 rounded-xl border border-stone-200 dark:border-white/15 bg-white/85 dark:bg-white/5 px-4 py-2.5 text-sm text-stone-900 dark:text-[#FFF8F0] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl btn-gradient px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </section>

            {/* Live Cart Side Panel (Desktop) */}
            <aside className="hidden lg:flex lg:col-span-4 flex-col rounded-3xl glass-panel overflow-hidden h-[calc(100vh-12.5rem)] min-h-[540px]">
              <div className="px-5 py-4 border-b border-stone-200/60 dark:border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#FF6B35]" />
                  <h3 className="text-sm font-bold text-stone-900 dark:text-[#FFF8F0]">Your Cart</h3>
                </div>
                <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                  {cart?.item_count ?? 0} {(cart?.item_count ?? 0) === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {!cart || cart.items.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4 text-stone-500 dark:text-stone-400">
                    <ShoppingBag className="w-8 h-8 mb-2 opacity-40" />
                    <p className="text-xs font-medium">Your cart is empty</p>
                    <p className="text-[11px] mt-1">
                      Ask Genie to add a dish and it will appear here live.
                    </p>
                  </div>
                ) : (
                  <>
                    {cart.restaurant && (
                      <div className="text-xs font-semibold text-[#C2410C] dark:text-[#FFB347] pb-1">
                        {cart.restaurant.name} · {cart.eta?.total_eta_mins ?? cart.restaurant.eta_mins} mins
                      </div>
                    )}
                    {cart.items.map((item) => (
                      <div
                        key={item.dish_id}
                        className="rounded-xl bg-white/75 dark:bg-white/5 border border-stone-200/60 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-stone-900 dark:text-[#FFF8F0] truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400">
                            {item.quantity} × ₹{item.unit_price_inr}
                          </div>
                        </div>
                        <span className="font-bold text-stone-800 dark:text-stone-100 shrink-0">
                          ₹{item.line_total_inr}
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>

              <div className="p-4 border-t border-stone-200/60 dark:border-white/10 space-y-2.5 bg-white/50 dark:bg-black/20">
                <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-300">
                  <span>Total (incl. fees &amp; GST)</span>
                  <span className="text-sm font-bold text-stone-900 dark:text-[#FFF8F0]">
                    ₹{cart?.pricing.total_inr ?? 0}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  disabled={!cart || cart.items.length === 0}
                  className="w-full rounded-xl btn-gradient py-2.5 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Review &amp; Place Order
                </button>
              </div>
            </aside>
          </div>
        )}

        {tab === "intelligence" && user && token && (
          <MealStudioHub
            token={token}
            user={user}
            onCartUpdated={(c) => setCart(c)}
            onToast={showToast}
          />
        )}

        {tab === "explore" && user && token && (
          <RestaurantExplorer
            token={token}
            user={user}
            initialQuery={explorePreset.query}
            initialDiet={explorePreset.diet}
            onCartUpdated={(c) => setCart(c)}
            onToast={showToast}
          />
        )}

        {tab === "insights" && user && token && (
          <MyGenieHub token={token} onToast={showToast} />
        )}

        {tab === "orders" && token && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <EmptyState
                icon={<Truck className="w-8 h-8 text-brand-500" />}
                title="No orders yet"
                description="Place an order from Ask Genie or your cart to track its progress here."
                action={
                  <button
                    onClick={() => setTab("explore")}
                    className="btn-gradient rounded-xl px-4 py-2 text-xs font-semibold text-white"
                  >
                    Explore Restaurants
                  </button>
                }
              />
            ) : (
              orders.map((ord) => (
                <OrderTrackerCard
                  key={ord.id}
                  orderId={ord.id}
                  token={token}
                  onCancelled={(updated) =>
                    setOrders((prev) =>
                      prev.map((o) => (o.id === updated.id ? updated : o))
                    )
                  }
                />
              ))
            )}
          </div>
        )}

        {tab === "manage" && user && token && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setManageView("ops")}
                className={`rounded-xl px-4 py-2 text-xs font-semibold border transition ${
                  manageView === "ops"
                    ? "btn-gradient text-white border-transparent shadow-md"
                    : "glass-panel text-stone-700 dark:text-stone-200 hover:border-brand-400"
                }`}
              >
                Restaurant &amp; Admin
              </button>
              <button
                onClick={() => setManageView("tools")}
                className={`rounded-xl px-4 py-2 text-xs font-semibold border transition ${
                  manageView === "tools"
                    ? "btn-gradient text-white border-transparent shadow-md"
                    : "glass-panel text-stone-700 dark:text-stone-200 hover:border-brand-400"
                }`}
              >
                Integrations &amp; Tools
              </button>
            </div>
            {manageView === "ops" ? (
              <OpsAdminHub
                token={token}
                userRole={user.role}
                onSwitchToken={async (demoTok) => {
                  const ok = await loadSession(demoTok);
                  if (ok) showToast("Switched account role.", "ok");
                  else showToast("Account not available.", "error");
                }}
                onToast={showToast}
              />
            ) : (
              <McpConsole
                token={token}
                onMintNewToken={() => mintFreshEvalToken()}
              />
            )}
          </div>
        )}
      </main>

      {/* Swiggy / Zomato Floating Sticky View-Cart Pill Bar */}
      {cart && cart.item_count > 0 && !cartOpen && tab !== "chat" && (
        <div className="fixed bottom-[76px] lg:bottom-5 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-30 sm:min-w-[340px]">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full btn-gradient rounded-2xl px-4 py-3 flex items-center justify-between gap-4 shadow-2xl active:scale-[0.98]"
          >
            <div className="text-left">
              <div className="text-xs font-extrabold leading-none">
                {cart.item_count} {cart.item_count === 1 ? "item" : "items"} · ₹{cart.pricing.total_inr}
              </div>
              {cart.restaurant && (
                <div className="text-[10px] text-white/85 mt-0.5 truncate max-w-[180px]">
                  {cart.restaurant.name}
                </div>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
              <ShoppingBag className="w-4 h-4" />
              View Cart →
            </span>
          </button>
        </div>
      )}

      {/* Mobile Frosted Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-3 inset-x-3 z-30 glass-nav rounded-2xl px-2 py-1.5 flex items-center justify-around shadow-xl pb-safe"
      >
        <button
          onClick={() => setTab("home")}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold transition ${
            tab === "home" ? "text-brand-600 dark:text-amber-400" : "text-stone-500 dark:text-stone-400"
          }`}
        >
          <Home className="w-4 h-4" />
          Home
        </button>
        <button
          onClick={() => setTab("explore")}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold transition ${
            tab === "explore" ? "text-brand-600 dark:text-amber-400" : "text-stone-500 dark:text-stone-400"
          }`}
        >
          <Compass className="w-4 h-4" />
          Explore
        </button>
        <button
          onClick={() => setTab("chat")}
          className="-mt-5 flex flex-col items-center gap-0.5 px-4 py-2.5 rounded-2xl btn-gradient text-white shadow-lg shadow-brand-500/30 text-[10px] font-bold"
        >
          <Sparkles className="w-5 h-5" />
          Genie
        </button>
        <button
          onClick={() => setTab("orders")}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold transition ${
            tab === "orders" ? "text-brand-600 dark:text-amber-400" : "text-stone-500 dark:text-stone-400"
          }`}
        >
          <Truck className="w-4 h-4" />
          Orders
        </button>
        <button
          onClick={() => setProfileOpen(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold text-stone-500 dark:text-stone-400 hover:text-brand-600 dark:hover:text-amber-400 transition"
        >
          <User className="w-4 h-4" />
          Profile
        </button>
      </nav>

      {/* Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        user={user}
        token={token}
        onCartUpdated={(c) => setCart(c)}
        onUserUpdated={(u) => setUser(u)}
        onOrderPlaced={handleOrderPlaced}
        onOpenGames={() => setGamesOpen(true)}
      />

      {/* Brain Games & Reasonable Coupons */}
      <BrainGamesModal
        open={gamesOpen}
        onClose={() => setGamesOpen(false)}
        token={token}
        onToast={showToast}
        onApplyCoupon={async (code) => {
          const res = await fetch("/api/cart/coupon", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ code }),
          });
          const json = await res.json();
          if (res.ok && json.cart) {
            setCart(json.cart);
            setCartOpen(true);
            showToast(`Coupon ${code} applied to cart!`, "ok");
          } else {
            showToast(json.message || "Add qualifying items to your cart first to apply this coupon.", "error");
          }
        }}
      />

      {/* GenieVision Multimodal Modal */}
      <VisionModal
        open={visionOpen}
        onClose={() => setVisionOpen(false)}
        token={token}
        onToast={showToast}
      />

      {/* Competition Demo Mode, GenieGuard Security Lab & Project Evidence */}
      <CompetitionDemoModal
        open={demoModalOpen}
        initialTab={demoModalTab}
        onClose={() => setDemoModalOpen(false)}
        onRunPrompt={(prompt) => {
          setTab("chat");
          void sendMessage(prompt);
        }}
        onRunSequence={(prompts) => void runDemoSequence(prompts)}
        onOpenVision={() => setVisionOpen(true)}
        onOpenCart={() => setCartOpen(true)}
        onResetSession={async () => {
          await mintFreshEvalToken();
          setMessages([
            {
              id: `welcome_${Date.now()}`,
              role: "assistant",
              content:
                "Fresh isolated demo session ready! Try any scenario, ask naturally, or switch preferences anytime.",
            },
          ]);
          showToast("Demo session reset cleanly.", "ok");
        }}
      />

      {/* Food Preferences Modal */}
      {profileOpen && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl glass-premium surface-readable shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#211916] to-[#382A24] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-400" />
                <div>
                  <h2 className="text-sm font-semibold">Food Preferences</h2>
                  <p className="text-[11px] text-stone-300">Diet, allergies &amp; delivery city</p>
                </div>
              </div>
              <button
                onClick={() => setProfileOpen(false)}
                aria-label="Close preferences"
                className="text-stone-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-5 pt-3 flex gap-2 border-b border-stone-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setProfileTab("prefs")}
                className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition ${
                  profileTab === "prefs"
                    ? "border-[#FF6B35] text-stone-900 dark:text-white"
                    : "border-transparent text-stone-500 dark:text-stone-400"
                }`}
              >
                Preferences
              </button>
              <button
                type="button"
                onClick={() => setProfileTab("account")}
                className={`pb-2.5 px-2 text-xs font-semibold border-b-2 transition ${
                  profileTab === "account"
                    ? "border-[#FF6B35] text-stone-900 dark:text-white"
                    : "border-transparent text-stone-500 dark:text-stone-400"
                }`}
              >
                Account (Log In / Sign Up)
              </button>
            </div>
            {profileTab === "account" ? (
              <form onSubmit={handleAccountSubmit} className="p-5 space-y-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthMode("login")}
                    className={`flex-1 rounded-xl py-2 text-xs font-semibold border transition ${
                      authMode === "login"
                        ? "btn-gradient text-white border-transparent"
                        : "border-stone-200 dark:border-white/15 text-stone-700 dark:text-stone-200"
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode("signup")}
                    className={`flex-1 rounded-xl py-2 text-xs font-semibold border transition ${
                      authMode === "signup"
                        ? "btn-gradient text-white border-transparent"
                        : "border-stone-200 dark:border-white/15 text-stone-700 dark:text-stone-200"
                    }`}
                  >
                    Sign Up
                  </button>
                </div>
                {authMode === "signup" && (
                  <input
                    type="text"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
                  />
                )}
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
                />
                <input
                  type="password"
                  required
                  minLength={authMode === "signup" ? 8 : 1}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder={authMode === "signup" ? "Password (min 8 chars)" : "Password"}
                  className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-xl btn-gradient py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {authBusy ? "Please wait..." : authMode === "signup" ? "Create Account" : "Log In"}
                </button>
                {user.email && !user.email.endsWith("@twiggy.local") && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Currently signed in as {user.email}
                  </p>
                )}
              </form>
            ) : (
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-200 block mb-1.5">
                  Diet Preference
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {ALL_DIET_PREFERENCES.map((d) => (
                    <button
                      key={d}
                      onClick={() => updatePolicy({ diet_preference: d })}
                      className={`rounded-xl px-2 py-2 text-[11px] font-semibold border transition ${
                        user.diet_preference === d
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white/80 dark:bg-white/5 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-white/15 hover:border-stone-300"
                      }`}
                    >
                      {formatLabel(d)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="custom-allergen-input"
                  className="text-xs font-semibold text-stone-700 dark:text-stone-200 block mb-1.5"
                >
                  Allergies to Avoid
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const entries = allergenInput
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (!entries.length) return;
                    const next = Array.from(new Set([...user.allergens, ...entries]));
                    setAllergenInput("");
                    void updatePolicy({ allergens: next });
                  }}
                  className="flex gap-2"
                >
                  <input
                    id="custom-allergen-input"
                    type="text"
                    value={allergenInput}
                    onChange={(e) => setAllergenInput(e.target.value)}
                    placeholder="Type allergic item(s), e.g. Peanuts, Mushroom"
                    className="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B35]/50"
                  />
                  <button
                    type="submit"
                    className="rounded-xl btn-gradient px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                  >
                    Add
                  </button>
                </form>
                {user.allergens.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {user.allergens.map((alg) => (
                      <span
                        key={alg}
                        className="inline-flex items-center gap-1 rounded-full bg-red-600/90 text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Avoid: {formatLabel(alg)}
                        <button
                          type="button"
                          aria-label={`Remove ${formatLabel(alg)}`}
                          onClick={() => {
                            const next = user.allergens.filter((a) => a !== alg);
                            void updatePolicy({ allergens: next });
                          }}
                          className="hover:text-red-200"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1.5">
                    No allergies added yet. Press Enter or Add to block an item.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="custom-city-input"
                  className="text-xs font-semibold text-stone-700 dark:text-stone-200 block mb-1.5"
                >
                  Delivery City
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = cityInput.trim();
                    if (trimmed && trimmed !== user.default_city) {
                      void updatePolicy({ default_city: trimmed });
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    id="custom-city-input"
                    type="text"
                    list="delivery-city-suggestions"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    onBlur={() => {
                      const trimmed = cityInput.trim();
                      if (trimmed && trimmed !== user.default_city) {
                        void updatePolicy({ default_city: trimmed });
                      }
                    }}
                    placeholder="Enter any city"
                    className="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#FF6B35]/50"
                  />
                  <datalist id="delivery-city-suggestions">
                    {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  <button
                    type="submit"
                    className="rounded-xl border border-stone-300 dark:border-white/20 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10 shrink-0"
                  >
                    Save
                  </button>
                </form>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1.5">
                  You can enter any city. Current partner restaurants are listed in Bengaluru, Mumbai, Delhi, Hyderabad, Pune &amp; Chennai.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="delivery-address-input"
                    className="text-xs font-semibold text-stone-700 dark:text-stone-200 block mb-1"
                  >
                    Delivery Address
                  </label>
                  <input
                    id="delivery-address-input"
                    type="text"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    onBlur={() => {
                      const val = addressInput.trim() || null;
                      if (val !== (user.delivery_address || null)) {
                        void updatePolicy({ delivery_address: val });
                      }
                    }}
                    placeholder="Street, apartment, landmark"
                    className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white placeholder:text-stone-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="default-budget-input"
                    className="text-xs font-semibold text-stone-700 dark:text-stone-200 block mb-1"
                  >
                    Budget (₹)
                  </label>
                  <input
                    id="default-budget-input"
                    type="number"
                    min={1}
                    max={1000000}
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    onBlur={() => {
                      const num = Math.round(Number(budgetInput));
                      if (Number.isFinite(num) && num >= 1 && num !== user.monthly_budget_inr) {
                        void updatePolicy({ monthly_budget_inr: num });
                      }
                    }}
                    className="w-full rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2 text-xs text-stone-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200 dark:border-white/10 flex items-center justify-end gap-2">
                <button
                  onClick={async () => {
                    await mintFreshEvalToken();
                    setProfileOpen(false);
                    showToast("Started a fresh cart & order list.", "ok");
                  }}
                  className="rounded-xl border border-stone-300 dark:border-white/20 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10"
                >
                  Start Fresh
                </button>
                <button
                  onClick={() => setProfileOpen(false)}
                  className="rounded-xl btn-gradient px-5 py-2 text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

