import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api-handler";
import { ensureSeededDefaultUser } from "@/lib/gym-repo";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase-server";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false, users: [] });
  }
  try {
    await ensureSeededDefaultUser();
    const sb = getSupabaseAdmin();

    const { data, error } = await sb
      .from("users")
      .select("id, name, email, avatar_url, password_hash")
      .order("created_at", { ascending: true });
    if (error) throw error;

    const users = (data || []).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      avatar_url: u.avatar_url,
      has_password: u.password_hash ? 1 : 0,
    }));
    return NextResponse.json({ configured: true, users });
  } catch (err) {
    // console.log("GET /api/auth/status", err);
    return handleRouteError(err);
  }
}
