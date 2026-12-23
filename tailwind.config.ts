import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "'Times New Roman'", "serif"],
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "'Segoe UI'", "sans-serif"],
      },
      colors: {
        paper: "#faf9f6",
        ink: "#1a1a1a",
        charcoal: "#16181d",
        // Signature editorial red (matches the MPFM og-logo underline)
        accent: { DEFAULT: "#DC2626", deep: "#B91C1C" },
      },
      maxWidth: {
        editorial: "72rem",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
