"use client";
// Loads the AI tab only when it is opened.

import dynamic from "next/dynamic";

// The AI tab pulls in the run button, the result view and the key prompt; the other tabs never need them.
export const LazyAi = dynamic(() => import("./AiAnalysis").then((m) => m.AiAnalysis), {
  ssr: false,
  loading: () => <div className="skeleton h-64" aria-label="Loading" />,
});
