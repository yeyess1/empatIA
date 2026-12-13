import Image from "next/image";

/** Logo de EmpatIA (imagen liviana: 17 KB en WebP). `size` = alto visible en píxeles. */
export function Logo({ size = 40, priority = false }: { size?: number; priority?: boolean }) {
  const width = Math.round((377 / 112) * size);
  return <Image src="/logo-empatia.webp" alt="EmpatIA" width={width} height={size} priority={priority} className="h-auto" />;
}
