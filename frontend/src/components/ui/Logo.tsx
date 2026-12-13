import Image from "next/image";

/** Logo de EmpatIA (PNG del proyecto; next/image lo sirve optimizado). `size` = alto en píxeles; `className` puede ajustarlo por pantalla. */
export function Logo({ size = 40, priority = false, className = "" }: { size?: number; priority?: boolean; className?: string }) {
  const width = Math.round((377 / 112) * size);
  return <Image src="/logo-empatia.png" alt="EmpatIA" width={width} height={size} priority={priority} className={`w-auto ${className}`} style={{ height: size }} />;
}
