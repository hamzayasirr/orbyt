import localFont from "next/font/local";

/**
 * Primary display & UI typeface: Outfit (400, 500, 600, 700).
 * Source: user-provided Outfit_Complete.zip (WEB/fonts), self-hosted via next/font/local.
 * Used for branding, headings, navigation, buttons and prominent numbers.
 */
export const outfit = localFont({
  src: [
    { path: "./fonts/outfit/Outfit-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/outfit/Outfit-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/outfit/Outfit-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/outfit/Outfit-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-outfit",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

/**
 * Supporting body typeface: Nunito (400, 500, 600, 700).
 * Source: user-provided Nunito_Complete.zip (WEB/fonts), self-hosted via next/font/local.
 * Used for post content, descriptions, form fields and secondary metadata.
 */
export const nunito = localFont({
  src: [
    { path: "./fonts/nunito/Nunito-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/nunito/Nunito-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/nunito/Nunito-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/nunito/Nunito-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-nunito",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});
