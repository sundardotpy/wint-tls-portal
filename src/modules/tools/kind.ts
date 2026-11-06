// What a pasted link is, from its address: Google Sheets, Docs and Drive show as their file type; everything else is a website.
import type { ToolKind } from "./types";

export const kindOf = (url: URL): ToolKind =>
  url.hostname === "drive.google.com" ? "drive"
    : url.hostname === "docs.google.com" ? (url.pathname.startsWith("/spreadsheets") ? "sheet" : url.pathname.startsWith("/document") ? "doc" : "website")
      : "website";
