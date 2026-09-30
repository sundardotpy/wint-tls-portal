export type ToolKind = "website" | "sheet" | "doc" | "drive";
export type Tool = { id: number; name: string; url: string | null; kind: ToolKind; icon: string | null };
export type ToolCollection = { id: number; name: string; tools: Tool[] };
