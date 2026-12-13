import type { Metadata } from "next";
import { RequestScreen } from "@/components/features/request/RequestScreen";

export const metadata: Metadata = { title: "Solicitar un apoyo" };

// Vista 1.3 · Solicitar un apoyo (3 pasos: las pruebas fotográficas son Could y no entran).
export default function RequestPage() {
  return <RequestScreen />;
}
