/** @type {import('tailwindcss').Config} */

module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],

  darkMode: "class",

  theme: {
    container: {
      center: true,
      padding: "1rem",

      screens: {
        sm: "640px",
        md: "768px",
        lg: "1024px",
        xl: "1280px",
        "2xl": "1400px"
      }
    },

    extend: {
      colors: {
        primary: {
          DEFAULT: "#3b82f6",
          dark: "#2563eb",
          light: "#60a5fa"
        },

        surface: {
          bg: "#0b1120",
          card: "#111827",
          soft: "#1f2937"
        },

        success: "#16a34a",
        danger: "#dc2626",
        warning: "#f59e0b"
      },

      boxShadow: {
        glow:
          "0 0 25px rgba(59,130,246,.25)",

        soft:
          "0 10px 30px rgba(0,0,0,.18)"
      },

      borderRadius: {
        xl2: "1.25rem",
        xl3: "1.5rem",
        xl4: "2rem"
      },

      fontFamily: {
        sans: [
          "Inter",
          "Cairo",
          "Segoe UI",
          "sans-serif"
        ]
      },

      animation: {
        float:
          "float 3s ease-in-out infinite",

        fade:
          "fade .35s ease",

        pulseSoft:
          "pulseSoft 2s infinite"
      },

      keyframes: {
        float: {
          "0%,100%": {
            transform:
              "translateY(0)"
          },

          "50%": {
            transform:
              "translateY(-6px)"
          }
        },

        fade: {
          from: {
            opacity: 0,
            transform:
              "translateY(8px)"
          },

          to: {
            opacity: 1,
            transform:
              "translateY(0)"
          }
        },

        pulseSoft: {
          "0%,100%": {
            opacity: 1
          },

          "50%": {
            opacity: 0.65
          }
        }
      }
    }
  },

  plugins: []
};