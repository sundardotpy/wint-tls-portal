// Root layout: fonts, global styles, page metadata and viewport.
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeScript } from "./ThemeScript";

// Self-hosted. next/font preloads each file and sizes the stand-in font to match, so the text does not jump when it arrives.
const geist = localFont({ src: "../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2", weight: "100 900", variable: "--font-geist" });
const instrument = localFont({ src: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", weight: "400", variable: "--font-instrument", adjustFontFallback: "Times New Roman" });
const mono = localFont({ src: "../../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2", weight: "100 900", variable: "--font-geist-mono", preload: false, adjustFontFallback: false });

export const metadata: Metadata = {
  title: "CX TL Portal",
  description: "Wint Wealth CX · roster and TL query slots",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f4ec",
};

// Applies the saved theme before first paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem('wtl-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${instrument.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript code={themeScript} />
      </head>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
