import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatScreen } from "@/components/features/chat/ChatScreen";
import type { ChatMode } from "@/components/features/chat/conversations";
import { Notice } from "@/components/ui/Notice";

export const metadata: Metadata = { title: "Chat de ayuda" };

const MODES: ChatMode[] = ["pedir", "reportar"];

export function generateStaticParams() {
  return MODES.map((modo) => ({ modo }));
}

// Chat asistido: /chat/pedir (Modo 1) y /chat/reportar (Modo 2). Ruta aparte: solo se carga al abrirla.
export default function ChatPage({ params }: PageProps<"/chat/[modo]">) {
  return (
    <Suspense fallback={<Notice tone="loading" title="Abriendo el chat…" />}>
      <ChatByMode params={params} />
    </Suspense>
  );
}

async function ChatByMode({ params }: { params: PageProps<"/chat/[modo]">["params"] }) {
  const { modo } = await params;
  if (!MODES.includes(modo as ChatMode)) notFound();
  return <ChatScreen mode={modo as ChatMode} />;
}
