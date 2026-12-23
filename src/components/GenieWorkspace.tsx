"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Camera,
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
  X,
} from "lucide-react";
import {
  ALL_DIET_PREFERENCES,
  ALL_WEATHER_CONDITIONS,
  type CartView,
  type DietPreference,
  type OrderRecord,
  type UserProfile,
  type WeatherCondition,
} from "@/lib/types";
import { CartDrawer } from "./CartDrawer";
import { HomeHero } from "./HomeHero";
import { MarkdownText } from "./MarkdownText";
import { McpConsole } from "./McpConsole";
import { MealStudioHub } from "./MealStudioHub";
import { MyGenieHub } from "./MyGenieHub";
import { OpsAdminHub } from "./OpsAdminHub";
import { VisionModal } from "./VisionModal";
import { BrandLogo, GenieAvatar } from "./ui/BrandMark";
import { EmptyState, ThemeToggle } from "./ui/Glass";
import { OrderTrackerCard } from "./OrderTrackerCard";
import { RestaurantExplorer } from "./RestaurantExplorer";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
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
  const [allergenInput, setAllergenInput] = useState("");
  const [cityInput, setCityInput] = useState("");
  const [visionOpen, setVisionOpen] = useState(false);
  const [listening, setListening] = useState(false);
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
  }, [user?.default_city]);

  async function updatePolicy(patch: {
    diet_preference?: DietPreference;
    allergens?: string[];
    default_city?: string;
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

          if (evtName === "token") {
            const delta = String(payload.delta || "");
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
        prev.map((m) => (m.id === asstId ? { ...m, streaming: false } : m))
      );
    } finally {
      setSending(false);
    }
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
      {/* Floating Frosted Glass Navbar */}
      <header className="sticky top-2 z-30 mx-2 sm:mx-4 lg:mx-auto lg:w-full lg:max-w-7xl rounded-2xl glass-nav transition-colors">
        <div className="px-4 sm:px-5 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setTab("home")}
            className="text-left focus:outline-none rounded-xl"
          >
            <BrandLogo showTagline />
          </button>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Weather hook selector */}
            <div className="hidden md:flex items-center gap-1.5 rounded-xl bg-white/70 dark:bg-white/5 border border-stone-200/80 dark:border-white/10 px-2.5 py-1.5 text-xs">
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
                  <option key={w} value={w} className="bg-white dark:bg-[#211916]">
                    {formatLabel(w)}
                  </option>
                ))}
              </select>
            </div>

            {/* Diet & Allergy Pill */}
            {user && (
              <button
                onClick={() => setProfileOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/75 dark:bg-white/5 border border-stone-200/80 dark:border-white/10 hover:border-brand-400 px-2.5 py-1.5 text-xs transition"
              >
                <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="font-semibold text-stone-800 dark:text-stone-100">
                  {formatLabel(user.diet_preference)}
                </span>
                {user.allergens.length > 0 && (
                  <span className="hidden sm:inline rounded-md bg-red-100 dark:bg-red-500/25 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-300">
                    No {user.allergens.map(formatLabel).join(", ")}
                  </span>
                )}
                <SlidersHorizontal className="w-3 h-3 text-stone-400" />
              </button>
            )}

            <ThemeToggle dark={darkMode} onToggle={toggleTheme} />

            {/* Cart Button */}
            <button
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-xl btn-gradient px-3.5 py-1.5 text-xs font-semibold text-white transition"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cart</span>
              {cart && cart.item_count > 0 && (
                <span className="ml-0.5 rounded-full bg-stone-950/85 px-1.5 py-0.2 text-[10px] font-bold text-amber-300">
                  {cart.item_count}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-5 flex items-center gap-1 border-t border-stone-200/60 dark:border-white/10 overflow-x-auto">
          {(
            [
              { key: "home", label: "Home", icon: Home },
              { key: "chat", label: "Ask Genie", icon: MessageSquare },
              { key: "intelligence", label: "Meal Studio", icon: Sparkles },
              { key: "explore", label: "Explore", icon: Compass },
              { key: "insights", label: "My Genie", icon: BarChart3 },
              {
                key: "orders",
                label: `Orders${orders.length ? ` (${orders.length})` : ""}`,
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
                className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition whitespace-nowrap ${
                  active
                    ? "border-brand-500 text-brand-600 dark:text-amber-400"
                    : "border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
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
            searchValue={input}
            onSearchChange={setInput}
            onAskGenie={(prompt) => {
              setTab("chat");
              if (prompt?.trim()) void sendMessage(prompt);
            }}
            onExplore={() => {
              setExplorePreset({});
              setTab("explore");
            }}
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
          <div className="mx-auto max-w-4xl">
            {/* Clean Conversational Chat */}
            <section className="flex flex-col rounded-3xl glass-panel overflow-hidden h-[calc(100vh-12.5rem)] min-h-[540px]">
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
                          : "surface-readable text-stone-800 dark:text-stone-100 shadow-sm"
                      }`}
                    >
                      {m.role === "user" ? (
                        <p>{m.content}</p>
                      ) : (
                        <MarkdownText content={m.content || (m.streaming ? "Finding the best options..." : "")} />
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Suggestions */}
              <div className="px-4 py-2.5 border-t border-stone-200/60 dark:border-white/10 bg-white/40 dark:bg-black/20 flex gap-2 overflow-x-auto">
                {suggestedActions.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => sendMessage(prompt)}
                    disabled={sending}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full border border-stone-200/90 dark:border-white/15 bg-white/80 dark:bg-white/10 px-3 py-1 text-[11px] font-medium text-stone-700 dark:text-stone-200 hover:border-brand-400 hover:text-brand-600 dark:hover:text-amber-300 transition"
                  >
                    <Sparkles className="w-3 h-3 text-brand-500" />
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Chat Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="p-3 border-t border-stone-200/70 dark:border-white/10 bg-white/70 dark:bg-[#211916]/80 backdrop-blur-md flex items-center gap-2"
              >
                <select
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as "en-IN" | "hi-IN" | "te-IN")}
                  aria-label="Voice language"
                  className="hidden sm:block rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-2 py-2.5 text-[11px] font-medium text-stone-700 dark:text-stone-200"
                >
                  <option value="en-IN">EN</option>
                  <option value="hi-IN">HI</option>
                  <option value="te-IN">TE</option>
                </select>
                <button
                  type="button"
                  onClick={() => setVisionOpen(true)}
                  title="Upload food photo or menu"
                  aria-label="Upload food photo or menu"
                  className="rounded-xl border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-2.5 text-stone-600 dark:text-stone-300 hover:border-brand-400 transition"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={triggerVoiceInput}
                  title="Speak your order"
                  aria-label="Voice input"
                  className={`rounded-xl border px-3 py-2.5 transition ${
                    listening
                      ? "bg-red-600 border-red-600 text-white animate-pulse"
                      : "bg-white/80 dark:bg-white/5 border-stone-200 dark:border-white/15 text-stone-600 dark:text-stone-300 hover:border-brand-400"
                  }`}
                >
                  <Mic className="w-4 h-4" />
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
        token={token}
        onCartUpdated={(c) => setCart(c)}
        onOrderPlaced={handleOrderPlaced}
      />

      {/* GenieVision Multimodal Modal */}
      <VisionModal
        open={visionOpen}
        onClose={() => setVisionOpen(false)}
        token={token}
        onToast={showToast}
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
            <div className="p-5 space-y-4">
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
          </div>
        </div>
      )}
    </div>
  );
}

