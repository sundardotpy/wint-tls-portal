"use client";
// Renders the pre-paint theme script as executable during SSR and as a data block on the client so React 19 does not warn on client re-renders.

export function ThemeScript({ code }: { code: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
