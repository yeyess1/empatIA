// Acceso de demostración en 1 clic: el servidor hace el login con Supabase Auth usando
// DEMO_USER_PASSWORD (variable de SERVIDOR), así la contraseña nunca llega al navegador.

import { passwordGrant } from "@/lib/api/supabase-auth";

const DEMO_EMAILS: Record<string, string> = {
  alcaldia: "funcionario.pereira@demo.gov.co",
  fundacion: "ana@fundacionejemplo.org",
  control: "control@demo.gov.co",
  admin: "admin@demo.gov.co",
};

export async function POST(request: Request) {
  const { role } = (await request.json().catch(() => ({}))) as { role?: string };
  const email = role ? DEMO_EMAILS[role] : undefined;
  if (!email) return Response.json({ detail: "Rol de demostración desconocido." }, { status: 400 });

  const password = process.env.DEMO_USER_PASSWORD;
  if (!password) {
    return Response.json({ detail: "El acceso de demostración no está configurado en el servidor." }, { status: 503 });
  }
  try {
    const grant = await passwordGrant(email, password);
    if (!grant) return Response.json({ detail: "La cuenta de demostración no está disponible." }, { status: 401 });
    return Response.json(grant);
  } catch {
    return Response.json({ detail: "No pudimos conectar con el inicio de sesión." }, { status: 502 });
  }
}
