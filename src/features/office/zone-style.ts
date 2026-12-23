import {
  Briefcase,
  Coffee,
  ConciergeBell,
  LayoutGrid,
  type LucideIcon,
  Package,
  Phone,
  Server,
  Shirt,
  Sofa,
  Toilet,
  Users,
} from "lucide-react";
import type { ZoneType } from "@/db/schema";

/** Цвет (оттенок OKLCH) и значок для каждого типа зоны. */
export const ZONE_STYLE: Record<ZoneType, { hue: number; icon: LucideIcon }> = {
  OPENSPACE: { hue: 275, icon: LayoutGrid },
  RECEPTION: { hue: 200, icon: ConciergeBell },
  KITCHEN: { hue: 60, icon: Coffee },
  MEETING: { hue: 300, icon: Users },
  WC: { hue: 230, icon: Toilet },
  LOUNGE: { hue: 150, icon: Sofa },
  MANAGER: { hue: 20, icon: Briefcase },
  SERVER: { hue: 0, icon: Server },
  PHONE_BOOTH: { hue: 330, icon: Phone },
  STORAGE: { hue: 90, icon: Package },
  WARDROBE: { hue: 180, icon: Shirt },
};
