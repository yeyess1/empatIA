// Inicio de sesión con Supabase Auth por REST (password grant), sin @supabase/supabase-js.
// Lo usan el navegador (formulario) y el route handler /api/demo-login (servidor).

export interface PasswordGrant {
  accessToken: string;
  email: string;
  userName?: string;
}

/** null = correo o contraseña incorrectos. Lanza Error si Supabase no responde. */
export async function passwordGrant(email: string, password: string): Promise<PasswordGrant | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Falta configurar Supabase Auth");
  let response: Response;
  try {
    response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    });
  } catch {
    throw new Error("No hay conexión con el servicio de inicio de sesión");
  }
  if (response.status === 400 || response.status === 401) return null;
  if (!response.ok) throw new Error(`Supabase Auth respondió ${response.status}`);
  const data = (await response.json()) as {
    access_token: string;
    user?: { email?: string; user_metadata?: { full_name?: string; name?: string } };
  };
  return {
    accessToken: data.access_token,
    email: data.user?.email ?? email.trim(),
    userName: data.user?.user_metadata?.full_name ?? data.user?.user_metadata?.name,
  };
}
