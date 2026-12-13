import { Notice } from "@/components/ui/Notice";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-md p-6">
      <Notice tone="loading" title="Cargando…" />
    </main>
  );
}
