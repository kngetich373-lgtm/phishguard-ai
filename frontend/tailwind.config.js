/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#252D29",
        surface: "#F7F4ED",
        line: "#E8E2D8",
        forest: { DEFAULT: "#21483B", deep: "#17372E", soft: "#E8F0E9" },
        // Backwards-compatible aliases used by shared controls and scanner pages.
        brand: { DEFAULT: "#21483B", dark: "#17372E" },
        orange: { DEFAULT: "#C7653D", soft: "#F8E9E1" },
        sage: { DEFAULT: "#9BAF9A", soft: "#EDF1E9" },
        ochre: { DEFAULT: "#C49A45", soft: "#F6F0E2" },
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
