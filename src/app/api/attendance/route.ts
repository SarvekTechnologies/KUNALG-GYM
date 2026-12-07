import { NextResponse, type NextRequest } from 'next/server';
import { withAuth } from '@/lib/api-handler';
import { getLocalToday } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('attendance_records')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });
    if (error) throw error;

    const records = (data || []) as Array<{
      id: string;
      date: string;
      status: 'present' | 'rest' | 'missed';
      arrival_time: string;
      departure_time: string;
      duration_minutes: number | null;
      notes: string;
      updated_at: string;
    }>;

    const presentDates = new Set(records.filter((r) => r.status === 'present').map((r) => r.date));
    const restDates = new Set(records.filter((r) => r.status === 'rest').map((r) => r.date));

    const sortedPresent = Array.from(presentDates).sort();
    let longestStreak = 0;
    let currentStreak = 0;

    if (sortedPresent.length > 0) {
      const firstDate = new Date(`${sortedPresent[0]}T00:00:00Z`);
      const todayStr = getLocalToday();
      const todayDate = new Date(`${todayStr}T00:00:00Z`);
      let running = 0;

      for (let d = new Date(firstDate); d <= todayDate; d.setUTCDate(d.getUTCDate() + 1)) {
        const key = d.toISOString().slice(0, 10);
        if (presentDates.has(key)) {
          running += 1;
          if (running > longestStreak) longestStreak = running;
        } else if (restDates.has(key)) {
          // Rest day preserves streak
        } else if (key !== todayStr) {
          running = 0;
        }
      }
      currentStreak = running;
    }

    return NextResponse.json({
      records,
      stats: {
        totalVisits: presentDates.size,
        totalRestDays: restDates.size,
        totalMissedDays: records.filter((r) => r.status === 'missed').length,
        currentStreak,
        longestStreak,
      },
    });
  });
}
