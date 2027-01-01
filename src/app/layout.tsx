// Root layout: fonts, global styles, page metadata and viewport.
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "./ThemeScript";

// Downloaded at build time and served from our own domain.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "CX TL Portal",
  description: "Wint Wealth CX · roster and TL query slots",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#eeeeef",
};

// Applies the saved theme before first paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem('wtl-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <ThemeScript code={themeScript} />
      </head>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
