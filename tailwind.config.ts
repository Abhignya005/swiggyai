import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          orange: "#FF6B35",
          gold: "#FF9F1C",
          deep: "#C2410C",
          peach: "#FFD6BA",
          cream: "#FFF1E6",
          champagne: "#F5E6D3",
          canvas: "#FFFCF8",
          espresso: "#181412",
          espresso2: "#211916",
          surface: "#2D201B",
          elevated: "#382A24",
          darkText: "#FFF8F0",
          darkMuted: "#C4B5A8",
          darkOrange: "#FF8A50",
          darkGold: "#FFB347",
        },
        saffron: {
          50: "#FFF1E6",
          100: "#FFE3CC",
          200: "#FFD6BA",
          300: "#FFB347",
          400: "#FF9F1C",
          500: "#FF6B35",
          600: "#EA580C",
          700: "#C2410C",
        },
        forest: {
          600: "#16A34A",
          700: "#15803D",
        },
      },
      fontFamily: {
        display: [
          "Plus Jakarta Sans",
          "Manrope",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        brand: ["Manrope", "Plus Jakarta Sans", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        glass: "0 8px 32px rgba(74, 40, 20, 0.08)",
        "glass-lg": "0 16px 48px rgba(80, 40, 20, 0.14)",
        "glass-dark": "0 12px 40px rgba(0, 0, 0, 0.34)",
        glow: "0 10px 30px rgba(255, 107, 53, 0.32)",
      },
      borderRadius: {
        glass: "24px",
        "glass-lg": "28px",
      },
    },
  },
  plugins: [],
};

export default config;
