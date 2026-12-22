import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Good Food. Smarter Choices.",
  description:
    "Futuristic culinary intelligence with hybrid RAG, budget & group optimization, ingredient knowledge graph, and a deterministic zero-trust safety kernel.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('tg_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');else document.documentElement.classList.remove('dark');}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans min-h-screen ambient-canvas text-stone-900 dark:text-[#FFF8F0] antialiased selection:bg-brand-500/20 selection:text-brand-700 dark:selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}
