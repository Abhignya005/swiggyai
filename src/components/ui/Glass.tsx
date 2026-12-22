"use client";

import React from "react";
import { AlertTriangle, Moon, ShieldAlert, Sun } from "lucide-react";

export function GlassPanel({
  children,
  className = "",
  variant = "panel",
}: {
  children: React.ReactNode;
  className?: string;
  variant?: "panel" | "premium" | "readable" | "dark";
}) {
  const cls =
    variant === "premium"
      ? "glass-premium"
      : variant === "readable"
        ? "surface-readable rounded-[24px]"
        : variant === "dark"
          ? "glass-dark"
          : "glass-panel";
  return <div className={`${cls} ${className}`}>{children}</div>;
}

export function GradientButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF6B35] to-[#FF9F1C] text-white font-semibold shadow-glow hover:brightness-105 active:scale-[0.98] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
}

export function ThemeToggle({
  dark,
  onToggle,
}: {
  dark: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="h-9 w-9 rounded-xl glass-panel flex items-center justify-center text-stone-700 dark:text-[#FFB347] hover:scale-105 active:scale-95 transition"
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}

export function AllergenWarning({
  code,
  message,
}: {
  code?: string;
  message: string;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50/95 dark:bg-red-950/60 px-3 py-2 text-xs text-red-900 dark:text-red-200 flex items-start gap-2"
    >
      <ShieldAlert className="w-4 h-4 shrink-0 text-red-700 dark:text-red-400 mt-0.5" />
      <div className="min-w-0">
        {code && <span className="font-mono text-[10px] font-bold uppercase mr-1.5">{code}</span>}
        <span>{message}</span>
      </div>
    </div>
  );
}

export function NutritionRing({
  label,
  value,
  unit,
  percent,
  color = "#FF6B35",
}: {
  label: string;
  value: number | null;
  unit: string;
  percent: number;
  color?: string;
}) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = c - (clamped / 100) * c;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-14 h-14 flex items-center justify-center">
        <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
          <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(120,113,108,0.18)" strokeWidth="5" />
          <circle
            cx="28"
            cy="28"
            r={r}
            fill="none"
            stroke={value === null ? "rgba(120,113,108,0.35)" : color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={value === null ? c : offset}
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute text-[10px] font-bold text-stone-900 dark:text-[#FFF8F0]">
          {value === null ? "—" : value}
        </span>
      </div>
      <span className="text-[10px] font-medium text-stone-600 dark:text-[#C4B5A8]">
        {label} ({unit})
      </span>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="glass-panel p-3.5 space-y-3">
      <div className="h-36 w-full rounded-2xl skeleton-shimmer" />
      <div className="h-4 w-3/4 rounded-lg skeleton-shimmer" />
      <div className="h-3 w-1/2 rounded-lg skeleton-shimmer" />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass-panel p-10 text-center flex flex-col items-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-[#FFF1E6] dark:bg-[#382A24] flex items-center justify-center text-[#FF6B35]">
        {icon || <AlertTriangle className="w-5 h-5" />}
      </div>
      <h3 className="font-display text-base font-bold text-stone-900 dark:text-[#FFF8F0]">
        {title}
      </h3>
      <p className="text-xs text-stone-600 dark:text-[#C4B5A8] max-w-sm leading-relaxed">
        {description}
      </p>
      {action}
    </div>
  );
}

