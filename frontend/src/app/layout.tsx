import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { NavigationTracker } from "@/components/layout/BackButton";
import { plexMono, plexSans, plexSerif } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "EmpatIA · Apoyos por el sismo",
    template: "%s · EmpatIA",
  },
  description:
    "Consulta qué apoyos tienes por el sismo, sigue tu solicitud y reporta irregularidades. Pereira, Manizales y Cali.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6f4ee",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-CO"
      className={`${plexSans.variable} ${plexSerif.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {/* Registra las vistas visitadas para que «Volver» sepa si hay historial dentro de la app. */}
        <Suspense fallback={null}>
          <NavigationTracker />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
