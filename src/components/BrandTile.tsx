import sprite from "@/lib/brand-sprite.json";

/**
 * Logo da marca a partir do sprite único (/brand-sprite.webp): um só GET de
 * imagem para todas as marcas, recortado via background-position.
 * Marcas sem logo real usam monograma dentro do próprio sprite.
 */
export function BrandTile({ slug, size = 40, className = "" }: { slug: string; size?: number; className?: string }) {
  const pos = (sprite.positions as unknown as Record<string, [number, number]>)[slug];
  if (!pos) return null;
  const scale = size / sprite.cell;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-lg bg-white ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: "url(/brand-sprite.webp)",
        backgroundSize: `${sprite.cols * sprite.cell * scale}px ${sprite.rows * sprite.cell * scale}px`,
        backgroundPosition: `${-pos[0] * sprite.cell * scale}px ${-pos[1] * sprite.cell * scale}px`,
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}
