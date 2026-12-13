import localFont from "next/font/local";

// IBM Plex autoalojada, subset latino (woff2 de @fontsource, licencia OFL en src/fonts).
// Solo Plex Sans 400 se precarga: es la letra del cuerpo. Las demás llegan con swap
// para no pasar del presupuesto de 150 KB de la primera pantalla del comerciante.

export const plexSans = localFont({
  src: [
    { path: "../fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-plex-sans",
  display: "swap",
  preload: true,
  fallback: ["system-ui", "Arial", "sans-serif"],
});

export const plexSerif = localFont({
  src: [{ path: "../fonts/ibm-plex-serif-latin-600-normal.woff2", weight: "600", style: "normal" }],
  variable: "--font-plex-serif",
  display: "swap",
  preload: false,
  fallback: ["Georgia", "serif"],
});

export const plexMono = localFont({
  src: [{ path: "../fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400", style: "normal" }],
  variable: "--font-plex-mono",
  display: "swap",
  preload: false,
  fallback: ["ui-monospace", "Consolas", "monospace"],
});
