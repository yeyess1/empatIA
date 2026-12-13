import type { Metadata } from "next";
import { MySpaceScreen } from "@/components/features/citizen/MySpaceScreen";

export const metadata: Metadata = { title: "Mi espacio" };

// Vista 1.2 · Mi espacio. La sesión vive en el navegador (sessionStorage, 15 min).
export default function MySpacePage() {
  return <MySpaceScreen />;
}
