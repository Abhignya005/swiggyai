import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Food That Understands You",
  description:
    "Discover dishes tailored to your cravings, diet, allergies, budget, and plans — order easily and track your meal live.",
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
      <body className="font-sans min-h-screen ambient-canvas text-stone-900 dark:text-[#FFF8F0] antialiased selection:bg-brand-orange/20 selection:text-brand-deep dark:selection:text-amber-200 relative">
        {/* Luminous ambient orbs for crisp frosted-glass depth across every view */}
        <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
          <div className="ambient-orb animate-orb-drift w-[420px] h-[420px] -top-28 -left-24 bg-[#FF9F1C]/45 dark:bg-[#FF6B35]/35" />
          <div
            className="ambient-orb animate-orb-drift w-[460px] h-[460px] top-[18%] -right-32 bg-[#FF6B35]/35 dark:bg-[#FF9F1C]/22"
            style={{ animationDelay: "4s" }}
          />
          <div
            className="ambient-orb animate-orb-drift w-[380px] h-[380px] bottom-[-120px] left-[28%] bg-[#FFD6BA]/70 dark:bg-[#C2410C]/28"
            style={{ animationDelay: "8s" }}
          />
        </div>
        {children}
      </body>
    </html>
  );
}
