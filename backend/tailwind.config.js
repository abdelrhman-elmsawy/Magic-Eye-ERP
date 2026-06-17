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
          DEFAULT: "#2563eb",
          dark: "#1d4ed8",
          light: "#60a5fa"
        },

        surface: {
          DEFAULT: "#ffffff",
          dark: "#111827",
          muted: "#f8fafc"
        },

        background: {
          DEFAULT: "#f8fafc",
          dark: "#0f172a"
        },

        textMuted: "#64748b",

        border: "#e5e7eb",

        success: "#16a34a",
        danger: "#dc2626",
        warning: "#f59e0b",
        info: "#0891b2"
      },

      boxShadow: {
        glow:
          "0 0 25px rgba(59,130,246,.25)",

        soft:
          "0 10px 30px rgba(15,23,42,.08)",

        card:
          "0 8px 24px rgba(0,0,0,.08)"
      },

      borderRadius: {
        xl2: "1rem",
        xl3: "1.5rem",
        xl4: "2rem"
      },

      fontFamily: {
        sans: [
          "Inter",
          "Cairo",
          "Segoe UI",
          "Tahoma",
          "sans-serif"
        ]
      },

      transitionDuration: {
        250: "250ms",
        400: "400ms"
      },

      animation: {
        float:
          "float 3s ease-in-out infinite",

        fade:
          "fade .4s ease",

        pulseSlow:
          "pulse 2.5s ease-in-out infinite",

        slideUp:
          "slideUp .35s ease"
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
            opacity: 0
          },

          to: {
            opacity: 1
          }
        },

        slideUp: {
          from: {
            opacity: 0,
            transform:
              "translateY(10px)"
          },

          to: {
            opacity: 1,
            transform:
              "translateY(0)"
          }
        }
      }
    }
  },

  plugins: []
};