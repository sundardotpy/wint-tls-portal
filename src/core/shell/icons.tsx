// Maps each module's icon name in the registry to its icon.
import { Activity, BarChart3, CircleDot, Clock, Code2, Database, Link2, MessageSquare, UserCog, Users } from "lucide-react";
import type { ModuleIcon } from "@/modules/registry";

export const MODULE_ICON: Record<ModuleIcon, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  roster: Users,
  clock: Clock,
  database: Database,
  code: Code2,
  link: Link2,
  chat: MessageSquare,
  team: UserCog,
  chart: BarChart3,
  pulse: Activity,
  issue: CircleDot,
};
