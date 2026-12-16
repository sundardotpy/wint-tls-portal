// Extracts the toolkits and their connection status from a COMPOSIO_SEARCH_TOOLS result. Pure, so it can be tested.
export type Connector = {
  toolkit: string;
  description: string;
  connected: boolean;
  status: string;
  tools: string[];
};

export function parseConnectors(payload: unknown): Connector[] {
  if (!payload || typeof payload !== "object") return [];
  const wrapper = payload as { data?: unknown };
  const data = (wrapper.data && typeof wrapper.data === "object" ? wrapper.data : payload) as {
    toolkit_connection_statuses?: unknown;
    results?: unknown;
  };
  const statuses = Array.isArray(data.toolkit_connection_statuses) ? data.toolkit_connection_statuses : [];
  const results = Array.isArray(data.results) ? data.results : [];
  return statuses.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const r = raw as Record<string, unknown>;
    if (typeof r.toolkit !== "string") return [];
    const tools = new Set<string>();
    for (const item of results) {
      const x = item as { toolkits?: unknown; primary_tool_slugs?: unknown; related_tool_slugs?: unknown };
      if (!Array.isArray(x.toolkits) || !x.toolkits.includes(r.toolkit)) continue;
      for (const list of [x.primary_tool_slugs, x.related_tool_slugs]) {
        if (Array.isArray(list)) list.forEach((s) => { if (typeof s === "string") tools.add(s); });
      }
    }
    return [{
      toolkit: r.toolkit,
      description: typeof r.description === "string" ? r.description : "",
      connected: r.has_active_connection === true,
      status: typeof r.status_message === "string" ? r.status_message : "",
      tools: [...tools],
    }];
  });
}
