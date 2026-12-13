import type { Metadata } from "next";
import { ReportScreen } from "@/components/features/report/ReportScreen";

export const metadata: Metadata = { title: "Reportar algo irregular" };

// Formulario ciudadano para notificar un incidente o irregularidad.
export default function ReportPage() {
  return <ReportScreen />;
}
