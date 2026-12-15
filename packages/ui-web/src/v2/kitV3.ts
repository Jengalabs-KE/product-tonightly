// Copy of packages/tokens/src/v3/generated.ts (run `pnpm tokens:v2`). Do not edit.
// Generated from design/prototype-v3/tokens.css by packages/tokens/scripts/build.mjs. Do not edit.
// Kit v3 roles (prototype v3, approved 13 Dec 2026). Brand colours, type and spacing are in ../v2.
// Mixed colours are written as #RRGGBBAA: color-mix(in srgb, X p%, transparent) is X at p% alpha.
export const kitV3 = {
  "font": {
    "body": [
      "-apple-system",
      "SF Pro Text",
      "BlinkMacSystemFont",
      "Inter",
      "Roboto Flex",
      "Roboto",
      "system-ui",
      "sans-serif"
    ],
    "ui-title": [
      "-apple-system",
      "SF Pro Display",
      "Inter Display",
      "Inter",
      "Roboto Flex",
      "system-ui",
      "sans-serif"
    ],
    "display": [
      "Figtree",
      "Inter Display",
      "-apple-system",
      "system-ui",
      "sans-serif"
    ]
  },
  "typography": {
    "footnote-em": {
      "fontWeight": 600,
      "fontSize": 13,
      "lineHeight": 18,
      "family": "body",
      "letterSpacing": -0.08
    },
    "caption-em": {
      "fontWeight": 600,
      "fontSize": 12,
      "lineHeight": 16,
      "family": "body",
      "letterSpacing": 0
    },
    "tab": {
      "fontWeight": 600,
      "fontSize": 10,
      "lineHeight": 12,
      "family": "body",
      "letterSpacing": 0
    },
    "num": {
      "fontWeight": 700,
      "fontSize": 22,
      "lineHeight": 28,
      "family": "ui-title",
      "letterSpacing": 0
    }
  },
  "space": {
    "0-5": 2
  },
  "hit": 44,
  "radius": {
    "bubble": 20
  },
  "shadow": {
    "knob": "0 3px 8px #0000001F,0 0 0 .5px #0000000F"
  },
  "scrim": {
    "angle": 180,
    "stops": [
      [
        0,
        "#17181C00"
      ],
      [
        0.3,
        "#17181C26"
      ],
      [
        0.62,
        "#17181C8C"
      ],
      [
        1,
        "#17181CD9"
      ]
    ]
  },
  "scrim-top": {
    "angle": 0,
    "stops": [
      [
        0,
        "#17181C00"
      ],
      [
        1,
        "#17181C66"
      ]
    ]
  },
  "art": {
    "night": "#182F78",
    "cobalt": "#2457F5",
    "sky": "#93B2FF",
    "jac": "#9B3CD9",
    "jac-soft": "#D585F5",
    "lamp": "#FFB547",
    "leaf": "#1A7F46",
    "ink": "#17181C"
  },
  "theme": {
    "light": {
      "primary-fill": "#2457F5",
      "on-primary-fill": "#FFFFFF",
      "success-text": "#136B3A",
      "warning-text": "#8A4600",
      "error-text": "#B01E2A",
      "success-soft": "#DFF3E7",
      "warning-soft": "#FFF0D9",
      "error-soft": "#FFE3E4",
      "control-edge": "#8A8D94",
      "switch-on": "#1F9D55",
      "card": "#FFFFFF",
      "card-raised": "#FFFFFF",
      "sheet": "#F5F6F8",
      "fill": "#17181C12",
      "fill-2": "#17181C1F",
      "hair": "#17181C1F",
      "glass": "#FFFFFFC7",
      "skel": "#E6E8EC",
      "map-land": "#ECEDF1",
      "map-road": "#FFFFFF",
      "map-park": "#DFF3E7",
      "map-water": "#DFE8FF",
      "elev": "0 8px 24px #17181C1F,0 1px 2px #17181C14"
    },
    "dark": {
      "primary-fill": "#2457F5",
      "on-primary-fill": "#FFFFFF",
      "success-text": "#4CD483",
      "warning-text": "#FFB547",
      "error-text": "#FF6B70",
      "success-soft": "#1F3A2A",
      "warning-soft": "#3D2E14",
      "error-soft": "#45202A",
      "control-edge": "#7A7D85",
      "switch-on": "#2FBF68",
      "card": "#202227",
      "card-raised": "#2A2C32",
      "sheet": "#202227",
      "fill": "#F3F4F617",
      "fill-2": "#F3F4F626",
      "hair": "#F3F4F61F",
      "glass": "#202227CC",
      "skel": "#2A2C32",
      "map-land": "#202227",
      "map-road": "#383B42",
      "map-park": "#1F3A2A",
      "map-water": "#1D2747",
      "elev": "0 0 0 .5px #F3F4F61F"
    }
  }
} as const;
