import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter"; // self-hosted, no Google Fonts call at build time
import "./globals.css";

export const metadata: Metadata = {
  title: "CX TL Portal",
  description: "Wint Wealth CX · roster and TL query slots",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e8a5f",
};

// Applies the saved theme before first paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem('wtl-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
