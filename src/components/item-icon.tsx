import {
  Wheat, Coffee, GlassWater, CupSoda, Utensils, Soup, Drumstick, Cookie, Croissant,
  ChefHat, Apple, Carrot, Candy, Droplets, Egg, Milk, IceCreamCone, Flame, Cigarette,
  Tent, ParkingCircle, Speaker, Lightbulb, Armchair, Trash2, Camera, Music, Users,
  HandHelping, ShoppingBasket, Package, Sparkles,
} from "lucide-react";
import { itemIconKey, type ItemIconKey, type ItemIconTone } from "@/lib/item-icon";
import type { ItemCategory, ItemKind } from "@/lib/types";

const ICONS: Record<ItemIconKey, React.ComponentType<{ className?: string }>> = {
  wheat: Wheat, coffee: Coffee, glassWater: GlassWater, cupSoda: CupSoda, utensils: Utensils,
  soup: Soup, drumstick: Drumstick, cookie: Cookie, croissant: Croissant, chefHat: ChefHat,
  apple: Apple, carrot: Carrot, candy: Candy, droplets: Droplets, egg: Egg, milk: Milk,
  iceCreamCone: IceCreamCone, flame: Flame, cigarette: Cigarette, tent: Tent,
  parkingCircle: ParkingCircle, speaker: Speaker, lightbulb: Lightbulb, armchair: Armchair,
  trash2: Trash2, camera: Camera, music: Music, users: Users, handHelping: HandHelping,
  shoppingBasket: ShoppingBasket, package: Package, sparkles: Sparkles,
};

const TONES: Record<ItemIconTone, string> = {
  amber: "bg-amber-100 text-amber-700",
  emerald: "bg-emerald-100 text-emerald-700",
  sky: "bg-sky-100 text-sky-700",
  rose: "bg-rose-100 text-rose-600",
  violet: "bg-violet-100 text-violet-700",
  stone: "bg-stone-100 text-stone-500",
};

/** Ikon vektor yang mewakili benda kebutuhan (beras, kopi, tenda, gas, dll). */
export function ItemIcon({
  name,
  category,
  kind,
  className = "h-11 w-11",
  iconClassName = "h-5 w-5",
}: {
  name: string;
  category: ItemCategory;
  kind?: ItemKind;
  className?: string;
  iconClassName?: string;
}) {
  const pick = itemIconKey(name, category, kind);
  const Icon = ICONS[pick.key];
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-2xl ${TONES[pick.tone]} ${className}`}>
      <Icon className={iconClassName} />
    </span>
  );
}
