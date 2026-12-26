import {
  Baby, Brush, Droplets, Eye, Flower2, Hand, type LucideIcon, Palette, Scissors, Smile, Sparkles, Wind,
} from "lucide-react";

const RULES: [RegExp, LucideIcon][] = [
  [/infantil|kids|criança/i, Baby],
  [/barba|bigode/i, Smile],
  [/tint|color|luz|mecha|balayage|loir/i, Palette],
  [/hidrat|tratament|reconstru|cauteriz|botox|lavag/i, Droplets],
  [/escova|chapinha|babyliss|penteado/i, Wind],
  [/unha|manicure|pedicure|nail|esmalt|alonga/i, Hand],
  [/sobrancelha|cílio|cilio|lash|design/i, Eye],
  [/maqui|make/i, Brush],
  [/massag|spa|relax|drenag|limpeza de pele|facial/i, Flower2],
  [/corte|degrad|navalha|cabelo|fade|máquina|maquina/i, Scissors],
];

/** Ícone pelo nome/categoria do serviço (usado quando não há foto). */
export function serviceIcon(name: string, category?: string | null): LucideIcon {
  const text = `${name} ${category ?? ""}`;
  return RULES.find(([re]) => re.test(text))?.[1] ?? Sparkles;
}
