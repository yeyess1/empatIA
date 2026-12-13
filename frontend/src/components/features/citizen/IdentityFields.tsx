"use client";

import { useState } from "react";
import { DateSelect, EMPTY_DATE, toIsoDate, type DateParts } from "@/components/ui/DateSelect";
import { describedBy, Field, Input, Select } from "@/components/ui/Field";
import { DOC_LABEL } from "@/lib/format";
import type { DocType, IdentityInput } from "@/types";
import { IssueDateHint } from "./IssueDateHint";

export interface IdentityValue {
  docType: DocType;
  number: string;
  holderNumber: string; // cédula de quien consulta cuando el documento es NIT
  date: DateParts;
}

export const EMPTY_IDENTITY: IdentityValue = { docType: "CC", number: "", holderNumber: "", date: EMPTY_DATE };

export type IdentityErrors = Partial<Record<"number" | "holderNumber" | "date", string>>;

const DOC_TYPES: DocType[] = ["CC", "CE", "PPT", "NIT"];

export function validateIdentity(v: IdentityValue): { errors: IdentityErrors; identity?: IdentityInput } {
  const errors: IdentityErrors = {};
  const digits = v.number.replace(/\D/g, "");
  if (digits.length < 5 || digits.length > 12) errors.number = "Escribe el número completo, solo números.";
  const holder = v.holderNumber.replace(/\D/g, "");
  if (v.docType === "NIT" && (holder.length < 5 || holder.length > 12)) errors.holderNumber = "Escribe tu número de cédula.";
  const issueDate = toIsoDate(v.date);
  if (!issueDate) errors.date = "Elige el día, el mes y el año de expedición.";
  if (Object.keys(errors).length || !issueDate) return { errors };
  // Con NIT, la verificación se hace con la cédula de quien consulta (spec 1.1).
  const identity: IdentityInput =
    v.docType === "NIT"
      ? { docType: "CC", number: holder, issueDate }
      : { docType: v.docType, number: digits, issueDate };
  return { errors, identity };
}

interface IdentityFieldsProps {
  idPrefix: string;
  value: IdentityValue;
  onChange: (value: IdentityValue) => void;
  errors: IdentityErrors;
}

/** Tipo de documento, número (teclado numérico) y fecha de expedición en tres listas. */
export function IdentityFields({ idPrefix, value, onChange, errors }: IdentityFieldsProps) {
  const [showHint, setShowHint] = useState(false);
  const id = (name: string) => `${idPrefix}-${name}`;
  const isNit = value.docType === "NIT";

  return (
    <div className="flex flex-col gap-4">
      <Field id={id("doctype")} label="Tipo de documento">
        <Select
          id={id("doctype")}
          value={value.docType}
          onChange={(e) => onChange({ ...value, docType: e.target.value as DocType })}
        >
          {DOC_TYPES.map((t) => (
            <option key={t} value={t}>{DOC_LABEL[t]}</option>
          ))}
        </Select>
      </Field>

      <Field id={id("number")} label={isNit ? "NIT del negocio" : "Número de documento"} error={errors.number}>
        <Input
          id={id("number")}
          className="tabular text-lg tracking-wider"
          inputMode="numeric"
          autoComplete="off"
          placeholder="1088000101"
          maxLength={14}
          value={value.number}
          onChange={(e) => onChange({ ...value, number: e.target.value.replace(/[^\d]/g, "") })}
          aria-invalid={errors.number ? true : undefined}
          aria-describedby={describedBy(id("number"), undefined, errors.number)}
        />
      </Field>

      {isNit && (
        <Field id={id("holder")} label="Tu número de cédula" hint="Con NIT también pedimos la cédula de quien consulta." error={errors.holderNumber}>
          <Input
            id={id("holder")}
            className="tabular text-lg tracking-wider"
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            value={value.holderNumber}
            onChange={(e) => onChange({ ...value, holderNumber: e.target.value.replace(/[^\d]/g, "") })}
            aria-invalid={errors.holderNumber ? true : undefined}
            aria-describedby={describedBy(id("holder"), true, errors.holderNumber)}
          />
        </Field>
      )}

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 font-semibold">{isNit ? "Fecha de expedición de tu cédula" : "Fecha de expedición"}</legend>
        <DateSelect
          id={id("date")}
          value={value.date}
          onChange={(date) => onChange({ ...value, date })}
          invalid={Boolean(errors.date)}
          describedBy={errors.date ? `${id("date")}-error` : undefined}
        />
        {errors.date && (
          <p id={`${id("date")}-error`} role="alert" className="text-sm font-semibold text-danger">{errors.date}</p>
        )}
        <button
          type="button"
          className="min-h-touch self-start font-semibold text-primary underline underline-offset-4"
          aria-expanded={showHint}
          onClick={() => setShowHint((s) => !s)}
        >
          ¿Dónde la encuentro?
        </button>
        {showHint && <IssueDateHint />}
      </fieldset>
    </div>
  );
}
