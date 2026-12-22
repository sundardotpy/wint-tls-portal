// Root layout: fonts, global styles, page metadata and viewport.
import type { Metadata, Viewport } from "next";
// Self-hosted, no Google Fonts call at build time.
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource/instrument-serif";
import "./globals.css";
import { ThemeScript } from "./ThemeScript";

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
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript code={themeScript} />
      </head>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
