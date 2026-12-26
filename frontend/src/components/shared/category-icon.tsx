import {
  Baby, Brush, Droplets, Eye, Flower2, Footprints, Gem, Hand, Heart, type LucideIcon, Palette, Scissors, Smile, Sparkles, Wind,
} from "lucide-react";

/** Ícones disponíveis para categorias de serviço (mesmas chaves do backend). */
export const CATEGORY_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  scissors: { icon: Scissors, label: "Tesoura" },
  wind: { icon: Wind, label: "Escova" },
  palette: { icon: Palette, label: "Cor" },
  droplets: { icon: Droplets, label: "Tratamento" },
  sparkles: { icon: Sparkles, label: "Brilho" },
  hand: { icon: Hand, label: "Mãos" },
  footprints: { icon: Footprints, label: "Pés" },
  baby: { icon: Baby, label: "Infantil" },
  eye: { icon: Eye, label: "Olhos" },
  brush: { icon: Brush, label: "Maquiagem" },
  flower: { icon: Flower2, label: "Spa" },
  smile: { icon: Smile, label: "Barba" },
  gem: { icon: Gem, label: "Premium" },
  heart: { icon: Heart, label: "Cuidado" },
};

export function CategoryIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = name ? CATEGORY_ICONS[name]?.icon : undefined;
  return Icon ? <Icon aria-hidden className={className} /> : null;
}
