"use client";

// Tarjetas del chat con campos directos. Lo que se escribe aquí (cédula, fecha, nombre, celular)
// va directo a la API con el repositorio de datos y nunca pasa por el chat ni por el modelo.
// Enviar la solicitud o el reporte solo pasa cuando la persona toca el botón de la tarjeta.

import { useState, type ReactNode } from "react";
import { CircleAlert, Lock, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { describedBy, Field, Input } from "@/components/ui/Field";
import { ConsentBox } from "@/components/features/citizen/ConsentBox";
import {
  EMPTY_IDENTITY,
  IdentityFields,
  validateIdentity,
  type IdentityErrors,
  type IdentityValue,
} from "@/components/features/citizen/IdentityFields";
import { ApiError } from "@/lib/api/client";
import { lossLabel, modalityLabel, reportKindLabel, supportLabel, tradeLabel } from "@/lib/catalogs";
import type { RegistrationData, ReportSummaryData, RequestSummaryData } from "@/lib/chat-client";
import { isValidMobile } from "@/lib/drafts";
import { formatDate } from "@/lib/format";
import { saveCitizenSession } from "@/lib/session";
import type { Business, City } from "@/types";

const CARD = "w-full rounded-xl border border-border bg-surface p-4";

export function businessLabel(b: Business): string {
  return b.name?.trim() || `${tradeLabel(b.trade)} · ${b.comuna}`;
}

function problemText(error: unknown): string {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return error.message;
  return "No pudimos guardar ahora. Revisa tu señal e intenta de nuevo.";
}

function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="flex items-start gap-2 text-sm font-semibold text-danger">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{text}</span>
    </p>
  );
}

function PrivateNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      <Lock aria-hidden className="size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="flex flex-col gap-1">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="text-muted">{label}:</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Done({ children }: { children: ReactNode }) {
  return <div className={`${CARD} text-muted`}>{children}</div>;
}

/** Identificación para quien dice que ya se registró: usa la misma consulta de «Mi espacio». */
export function IdentificationCard({
  active,
  onDone,
}: {
  active: boolean;
  onDone: (result: { negocios: { folio: string; label: string }[]; found: boolean }) => void;
}) {
  const [value, setValue] = useState<IdentityValue>(EMPTY_IDENTITY);
  const [errors, setErrors] = useState<IdentityErrors>({});
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!active) return <Done>Datos verificados.</Done>;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { errors: found, identity } = validateIdentity(value);
    setErrors(found);
    setProblem(null);
    if (!identity) return;
    setPending(true);
    try {
      const { repo } = await import("@/lib/data");
      const result = await repo.consult(identity);
      if (result) {
        saveCitizenSession(result.session);
        onDone({ negocios: result.space.businesses.map((b) => ({ folio: b.folio, label: businessLabel(b) })), found: true });
      } else {
        onDone({ negocios: [], found: false });
      }
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`${CARD} flex flex-col gap-4`} aria-label="Tus datos">
      <IdentityFields idPrefix="chat-id" value={value} onChange={setValue} errors={errors} />
      <Problem text={problem} />
      <Button type="submit" block pending={pending} pendingLabel="Verificando…">Continuar</Button>
      <PrivateNote>Van directo al servidor, protegidos. El asistente no los ve.</PrivateNote>
    </form>
  );
}

/** Registro del negocio con lo que anotó el chat + los datos personales en campos directos. */
export function RegistrationCard({
  active,
  datos,
  onDone,
}: {
  active: boolean;
  datos: RegistrationData;
  onDone: (result: { folio: string; label: string }) => void;
}) {
  const [identity, setIdentity] = useState<IdentityValue>(EMPTY_IDENTITY);
  const [idErrors, setIdErrors] = useState<IdentityErrors>({});
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"name" | "phone" | "consent", string>>>({});
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!active) return <Done>Registro enviado.</Done>;

  const label = `${tradeLabel(datos.trade)} · ${modalityLabel(datos.modality)}`;
  const rows: [string, string][] = [
    ["Negocio", label],
    ["Dónde", [datos.comuna, datos.city].filter(Boolean).join(", ")],
    ["Pérdidas", datos.losses.map(lossLabel).join(", ") || "—"],
  ];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { errors: foundId, identity: verified } = validateIdentity(identity);
    const found: typeof errors = {};
    if (fullName.trim().length < 3) found.name = "Escribe tu nombre completo.";
    if (!isValidMobile(phone)) found.phone = "Escribe un celular de 10 dígitos que empiece por 3.";
    if (!consent) found.consent = "Para registrarte necesitamos tu autorización.";
    setIdErrors(foundId);
    setErrors(found);
    setProblem(null);
    if (!verified || Object.keys(found).length) {
      // El nombre queda arriba, fuera de la vista en el celular: llevar el foco al primer campo con error.
      const form = event.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!datos.city || !datos.comuna || !datos.estimatedLoss) {
      setProblem("Faltan datos del negocio. Usa «Ver formulario» para completarlos.");
      return;
    }
    setPending(true);
    try {
      const { repo } = await import("@/lib/data");
      const { certificate, session } = await repo.register({
        identity: verified,
        fullName: fullName.trim(),
        phone: phone.replace(/\D/g, ""),
        formal: false,
        businessName: label,
        trade: datos.trade,
        modality: datos.modality,
        city: datos.city as City,
        comuna: datos.comuna,
        losses: datos.losses,
        estimatedLoss: datos.estimatedLoss,
        origin: "chat",
      });
      saveCitizenSession(session);
      onDone({ folio: certificate.folio, label });
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`${CARD} flex flex-col gap-4`} aria-label="Registro de tu negocio">
      <Rows rows={rows} />
      <Field id="chat-reg-name" label="Nombre completo" error={errors.name}>
        <Input
          id="chat-reg-name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describedBy("chat-reg-name", undefined, errors.name)}
        />
      </Field>
      <IdentityFields idPrefix="chat-reg" value={identity} onChange={setIdentity} errors={idErrors} />
      <Field id="chat-reg-phone" label="Celular" error={errors.phone}>
        <Input
          id="chat-reg-phone"
          className="tabular"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="3001234567"
          maxLength={10}
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={describedBy("chat-reg-phone", undefined, errors.phone)}
        />
      </Field>
      <ConsentBox id="chat-reg-consent" checked={consent} onChange={setConsent} error={errors.consent}>
        Autorizo a EmpatIA a guardar mis datos para registrar mi negocio y revisar apoyos.
      </ConsentBox>
      <Problem text={problem} />
      <Button type="submit" block pending={pending} pendingLabel="Registrando…">Registrar mi negocio</Button>
      <PrivateNote>Tu cédula y tu celular van directo al servidor, cifrados. El asistente no los ve.</PrivateNote>
    </form>
  );
}

/** Resumen de la solicitud. Solo el botón Enviar de la persona la crea. */
export function RequestSummaryCard({
  active,
  datos,
  token,
  onDone,
}: {
  active: boolean;
  datos: RequestSummaryData;
  token: string | null;
  onDone: (folio: string) => void;
}) {
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"phone" | "consent", string>>>({});
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [needsIdentity, setNeedsIdentity] = useState(false);

  const rows: [string, string][] = [
    ["Negocio", datos.businessLabel ?? datos.businessFolio ?? "—"],
    ["Pérdidas", datos.losses.map(lossLabel).join(", ") || "—"],
    ["Apoyo", supportLabel(datos.supportType) || "—"],
    ["Tu relato", datos.story || "Sin relato"],
  ];

  if (!active) return <Done><Rows rows={rows} /></Done>;

  if (!token || needsIdentity) {
    return (
      <div className="flex w-full flex-col gap-2">
        <p>Tu sesión se cerró por seguridad. Escribe otra vez tu documento para enviar la solicitud.</p>
        <IdentificationCard active onDone={() => setNeedsIdentity(false)} />
      </div>
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!isValidMobile(phone)) found.phone = "Escribe un celular de 10 dígitos que empiece por 3.";
    if (!consent) found.consent = "Para enviar necesitamos tu autorización.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length || !token) return;
    if (!datos.businessFolio || !datos.supportType) {
      setProblem("Falta elegir el negocio o el apoyo. Usa «Ver formulario».");
      return;
    }
    setPending(true);
    try {
      const { repo } = await import("@/lib/data");
      const certificate = await repo.submitRequest({
        token,
        businessFolio: datos.businessFolio,
        losses: datos.losses,
        supportType: datos.supportType,
        story: datos.story,
        phone: phone.replace(/\D/g, ""),
        consent: true,
        origin: "chat",
        chatConversationId: datos.chatConversationId,
      });
      onDone(certificate.folio);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setNeedsIdentity(true);
      else setProblem(problemText(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`${CARD} flex flex-col gap-4`} aria-label="Resumen de tu solicitud">
      <p className="font-semibold">Tu solicitud</p>
      <Rows rows={rows} />
      <Field id="chat-sol-phone" label="Celular para avisarte" error={errors.phone}>
        <Input
          id="chat-sol-phone"
          className="tabular"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="3001234567"
          maxLength={10}
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={describedBy("chat-sol-phone", undefined, errors.phone)}
        />
      </Field>
      <ConsentBox id="chat-sol-consent" checked={consent} onChange={setConsent} error={errors.consent}>
        Autorizo el uso de mis datos para revisar esta solicitud.
      </ConsentBox>
      <Problem text={problem} />
      <Button type="submit" block pending={pending} icon={<SendHorizontal aria-hidden className="size-5" />}>
        Enviar solicitud
      </Button>
    </form>
  );
}

/** Resumen del reporte. Crea el reporte, o completa el de «No lo recibí», solo con Confirmar. */
export function ReportSummaryCard({
  active,
  datos,
  token,
  onDone,
}: {
  active: boolean;
  datos: ReportSummaryData;
  token: string | null;
  onDone: (folio: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const rows: [string, string][] = [
    ["Qué pasó", reportKindLabel(datos.kind)],
    ...(datos.city ? [["Ciudad", datos.city] as [string, string]] : []),
    ...(datos.neighborhood ? [["Barrio", datos.neighborhood] as [string, string]] : []),
    ...(datos.approxDate ? [["Cuándo", `Cerca del ${formatDate(datos.approxDate)}`] as [string, string]] : []),
    ["Cómo", datos.anonymous ? "Anónimo" : "Con mis datos"],
    ["Tu relato", datos.story || "Sin relato"],
  ];

  if (!active) return <Done><Rows rows={rows} /></Done>;

  async function confirm() {
    setPending(true);
    setProblem(null);
    try {
      const { repo } = await import("@/lib/data");
      const certificate =
        datos.reportFolio && token
          ? await repo.addReportDetails({
              token,
              reportFolio: datos.reportFolio,
              story: datos.story || undefined,
              neighborhood: datos.neighborhood ?? undefined,
              approxDate: datos.approxDate ?? undefined,
            })
          : await repo.createReport({
              kind: datos.kind,
              story: datos.story.length >= 3 ? datos.story : reportKindLabel(datos.kind),
              anonymous: datos.anonymous,
              city: datos.city ?? undefined,
              neighborhood: datos.neighborhood ?? undefined,
              approxDate: datos.approxDate ?? undefined,
              deliveryFolio: datos.deliveryFolio ?? undefined,
              token: datos.anonymous ? undefined : (token ?? undefined),
            });
      onDone(certificate.folio);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={`${CARD} flex flex-col gap-4 ${datos.urgente ? "border-2 border-danger" : ""}`} role="group" aria-label="Resumen de tu reporte">
      <p className="font-semibold">{datos.urgente ? "Reporte urgente" : "Tu reporte"}</p>
      <Rows rows={rows} />
      <Problem text={problem} />
      <Button block pending={pending} onClick={() => void confirm()}>
        {datos.urgente ? "Enviar reporte urgente" : "Confirmar reporte"}
      </Button>
    </div>
  );
}
