/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Channels live in app/globals.css, so the "/50" opacity suffix works.
        paper: "rgb(var(--paper) / <alpha-value>)",
        cream: "rgb(var(--cream) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        olive: {
          DEFAULT: "rgb(var(--olive) / <alpha-value>)",
          deep: "rgb(var(--olive-deep) / <alpha-value>)",
        },
        accent: "rgb(var(--accent) / <alpha-value>)",
        red: {
          DEFAULT: "rgb(var(--red) / <alpha-value>)",
          deep: "rgb(var(--red-deep) / <alpha-value>)",
          brick: "rgb(var(--brick) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans-ui)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-serif-display)", "ui-serif", "Georgia", "serif"],
        fredoka: ["var(--font-fredoka)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
