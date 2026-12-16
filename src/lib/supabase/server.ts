import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Safe no-op inside Server Component renders.
        }
      },
    },
  });
}

/**
 * Returns a server Supabase client using SUPABASE_SERVICE_ROLE_KEY if configured
 * (full RLS-bypass write access), or the publishable key for RLS-guarded inserts.
 */
export function createSupabaseBookingClient(): {
  client: SupabaseClient;
  hasServiceRole: boolean;
} | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url) return null;

  if (serviceRoleKey && !serviceRoleKey.startsWith("your_")) {
    return {
      client: createClient(url, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      hasServiceRole: true,
    };
  }

  if (publishableKey) {
    return {
      client: createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      hasServiceRole: false,
    };
  }

  return null;
}
