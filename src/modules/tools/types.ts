// Shapes of tools and collections.
export type ToolKind = "website" | "sheet" | "doc" | "drive";
export type Tool = { id: number; name: string; url: string | null; kind: ToolKind; icon: string | null; /** Who added it from the Tools page; null for the built-in links. */ addedBy?: string | null; /** Listed but not ready: shown as "Coming soon" with no link. */ soon?: boolean };
export type ToolCollection = { id: number; name: string; tools: Tool[] };
