/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#12231B",
        surface: "#F6FAF7",
        line: "#E2EBE5",
        signal: { DEFAULT: "#087443", soft: "#E5F5EC" },
        caution: { DEFAULT: "#A86B12", soft: "#FFF4D9" },
        danger: { DEFAULT: "#B42318", soft: "#FBEAE8" },
        brand: { DEFAULT: "#087443", dark: "#075B36" },
        emerald: { 650: "#07824D" },
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["'Inter'", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(18,35,27,0.04), 0 8px 28px rgba(18,35,27,0.045)",
        soft: "0 18px 60px rgba(8,116,67,0.12)",
      },
    },
  },
  plugins: [],
}
