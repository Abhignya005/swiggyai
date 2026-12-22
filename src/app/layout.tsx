import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Zero-Trust MCP Food Commerce",
  description:
    "Deterministic food commerce kernel and Streamable HTTP MCP server enforcing diet, Jain, allergen, prompt-injection, and >₹2,000 checkout lease guardrails in code.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans min-h-screen bg-[#FAF9F7] text-slate-900">
        {children}
      </body>
    </html>
  );
}
