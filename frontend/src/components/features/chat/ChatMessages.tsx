import { Check, PencilLine } from "lucide-react";
import type { ChatItem } from "./conversations";

const BOT = "max-w-[85%] self-start rounded-xl rounded-tl-sm border border-border bg-surface px-4 py-3";
const USER = "max-w-[85%] self-end rounded-xl rounded-tr-sm bg-primary px-4 py-3 text-white";

/** Pinta la conversación de ejemplo: burbujas, «Anoté esto», opciones y folios. */
export function ChatMessages({ items }: { items: ChatItem[] }) {
  return (
    <ol className="flex flex-col gap-3" aria-label="Conversación">
      {items.map((item, i) => (
        <li key={i} className={item.kind === "user" ? USER : item.kind === "options" ? "self-start" : BOT}>
          {item.kind === "bot" && <p>{item.text}</p>}
          {item.kind === "user" && (
            <p>
              <span className="sr-only">Tú: </span>
              {item.text}
            </p>
          )}
          {item.kind === "noted" && (
            <>
              <p className="font-semibold">{item.title}</p>
              <dl className="mt-1 text-muted">
                {item.rows.map(([label, value]) => (
                  <div key={label} className="flex gap-2">
                    <dt>{label}:</dt>
                    <dd className="text-foreground">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 flex flex-wrap gap-2" aria-hidden>
                <span className="inline-flex min-h-touch items-center gap-1 rounded-lg bg-primary px-4 font-semibold text-white">
                  <Check className="size-5" /> Está bien
                </span>
                <span className="inline-flex min-h-touch items-center gap-1 rounded-lg border-2 border-primary px-4 font-semibold text-primary">
                  <PencilLine className="size-5" /> Corregir
                </span>
              </div>
            </>
          )}
          {item.kind === "options" && (
            <ul className="flex flex-wrap gap-2" aria-label="Opciones que ofreció el asistente">
              {item.options.map((o) => (
                <li key={o} className="inline-flex min-h-touch items-center rounded-full border-2 border-primary bg-surface px-4 font-semibold text-primary">
                  {o}
                </li>
              ))}
            </ul>
          )}
          {item.kind === "folio" && (
            <>
              <p>{item.label}</p>
              <p className="tabular mt-1 font-semibold">{item.folio}</p>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
