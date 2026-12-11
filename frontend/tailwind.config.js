/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#30231D",
        surface: "#FFF7F1",
        line: "#F0DED2",
        forest: { DEFAULT: "#C96B3C", deep: "#A94F2D", soft: "#FCE8DD" },
        // Backwards-compatible aliases used by shared controls and scanner pages.
        brand: { DEFAULT: "#C96B3C", dark: "#A94F2D" },
        orange: { DEFAULT: "#D97757", soft: "#FCE8DD" },
        emerald: { 300: "#FDBA9A", 400: "#F49A70", 500: "#D97757" },
        sage: { DEFAULT: "#E7A27D", soft: "#FFF0E7" },
        ochre: { DEFAULT: "#E6A15D", soft: "#FFF1E2" },
        plum: { DEFAULT: "#76566E", soft: "#F0EAF0" },
        signal: { DEFAULT: "#287A58", soft: "#E8F2EC" },
        caution: { DEFAULT: "#B87925", soft: "#FBF1DE" },
        danger: { DEFAULT: "#B64A3F", soft: "#FBEAE8" },
        severe: { DEFAULT: "#71394B", soft: "#F3E8EC" },
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["'Inter'", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(37,45,41,0.04), 0 1px 12px rgba(37,45,41,0.04)",
        soft: "0 18px 55px rgba(52,48,39,0.08)",
      },
    },
  },
  plugins: [],
}
