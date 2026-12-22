"use client";

import React from "react";

/**
 * Original Twiggy Genie brand mark: serving bowl + gentle steam + AI sparkle.
 * Zero generic robot icons.
 */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-sm"
    >
      <defs>
        <linearGradient id="tgMarkGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF6B35" />
          <stop offset="1" stopColor="#FF9F1C" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#tgMarkGrad)" />
      {/* Serving bowl */}
      <path d="M16 35C16 43.284 23.163 50 32 50C40.837 50 48 43.284 48 35H16Z" fill="#FFF8F0" />
      <rect x="13" y="32" width="38" height="4" rx="2" fill="#FFF1E6" />
      {/* Gentle steam */}
      <path
        d="M24 25C24 21 27 21 27 17"
        stroke="#FFF8F0"
        strokeWidth="2.8"
        strokeLinecap="round"
        className="animate-steam"
      />
      <path
        d="M32 24C32 19 35 19 35 14"
        stroke="#FFF8F0"
        strokeWidth="2.8"
        strokeLinecap="round"
        className="animate-steam"
        style={{ animationDelay: "0.5s" }}
      />
      <path
        d="M40 25C40 21 43 21 43 17"
        stroke="#FFF8F0"
        strokeWidth="2.8"
        strokeLinecap="round"
        className="animate-steam"
        style={{ animationDelay: "1s" }}
      />
      {/* Sparkle */}
      <path
        d="M49 12L50.3 15.7L54 17L50.3 18.3L49 22L47.7 18.3L44 17L47.7 15.7L49 12Z"
        fill="#FFF8F0"
        className="animate-sparkle"
      />
    </svg>
  );
}

export function BrandLogo({ showTagline = false }: { showTagline?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <BrandMark size={36} />
      <div className="leading-none">
        <div className="font-brand text-[16px] font-extrabold tracking-tight text-stone-900 dark:text-[#FFF8F0]">
          Twiggy <span className="text-brand-gradient">Genie</span>
        </div>
        {showTagline && (
          <div className="mt-0.5 text-[10px] font-medium text-stone-500 dark:text-[#C4B5A8] tracking-wide">
            Good food. Smarter choices.
          </div>
        )}
      </div>
    </div>
  );
}

export function GenieAvatar({ size = 40, active = false }: { size?: number; active?: boolean }) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative rounded-2xl flex items-center justify-center shrink-0 bg-gradient-to-br from-[#FF6B35] to-[#FF9F1C] shadow-glow ${
        active ? "ring-4 ring-orange-300/50 dark:ring-orange-500/30" : ""
      }`}
    >
      <svg
        width={Math.round(size * 0.68)}
        height={Math.round(size * 0.68)}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <path d="M9 28C9 35.732 15.716 42 24 42C32.284 42 39 35.732 39 28H9Z" fill="#FFF8F0" />
        <rect x="6" y="25" width="36" height="3.5" rx="1.75" fill="#FFF1E6" />
        <path d="M18 19C18 15 21 15 21 11" stroke="#FFF8F0" strokeWidth="2.5" strokeLinecap="round" className="animate-steam" />
        <path d="M26 18C26 13.5 29 13.5 29 9" stroke="#FFF8F0" strokeWidth="2.5" strokeLinecap="round" className="animate-steam" style={{ animationDelay: "0.4s" }} />
        <path d="M36 9L37.2 12.2L40.5 13.4L37.2 14.6L36 17.8L34.8 14.6L31.5 13.4L34.8 12.2L36 9Z" fill="#FFF8F0" className="animate-sparkle" />
      </svg>
    </div>
  );
}

