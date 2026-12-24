import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Crave Smarter. Eat Happier.",
  description:
    "Your personal glass-crafted food concierge for diet-safe dishes, smart budgets, group orders, and live route tracking.",
  manifest: "/manifest.json",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('tg_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');else document.documentElement.classList.remove('dark');}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans min-h-screen ambient-canvas text-stone-900 dark:text-[#FAF6F1] antialiased selection:bg-[#FF5E2B]/25 selection:text-[#C2410C] dark:selection:text-amber-200 relative">
        {/* Aurora glass-refraction mesh + architectural dot grid */}
        <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
          <div className="absolute inset-0 ambient-grid" />
          <div className="ambient-orb animate-orb-drift w-[520px] h-[520px] -top-40 left-[8%] bg-[#FF6B35]/40 dark:bg-[#FF5E2B]/32" />
          <div
            className="ambient-orb animate-orb-drift w-[480px] h-[480px] -top-20 right-[4%] bg-[#FFB347]/42 dark:bg-[#FFA81A]/24"
            style={{ animationDelay: "5s" }}
          />
          <div
            className="ambient-orb animate-orb-drift w-[420px] h-[420px] bottom-[-140px] left-[32%] bg-[#FFD6BA]/65 dark:bg-[#E11D48]/18"
            style={{ animationDelay: "10s" }}
          />
        </div>
        {children}
      </body>
    </html>
  );
}
