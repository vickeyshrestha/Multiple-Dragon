import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { HighScoreRow, PlayerProfile, SavedSession } from './types';

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://fdnbohkxuhxmuvoletmg.supabase.co';
const SUPABASE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || 'sb_publishable_fecxk5etyuI8bYLWRFs5WQ_6VHgw7zT';

const TOKEN_STORAGE_KEY = 'cik_session_token';
const NAME_STORAGE_KEY = 'cik_player_name';
const LOCAL_SCORES_KEY = 'cik_local_high_scores';
const LOCAL_VISITS_KEY = 'cik_local_visit_logs';
/** Owner settings, kept on the owner's own devices only (no addresses are stored in the code). */
const OWNER_DEVICE_KEY = 'cik_owner_device';
const IGNORED_IPS_KEY = 'cik_ignored_ips';
function ignoredIps(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(IGNORED_IPS_KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}
/** Visit rows deleted from the admin screen (kept hidden even if the server refuses the delete). */
const HIDDEN_VISITS_KEY = 'cik_hidden_visit_ids';
function hiddenVisitIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(HIDDEN_VISITS_KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}

export interface VisitLogRow {
  id?: string;
  session_token: string;
  ip_address: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  device_type: string;
  os_name: string;
  browser_name: string;
  screen_res: string;
  user_agent: string;
  created_at?: string;
}

let client: SupabaseClient | null = null;
if (SUPABASE_URL && SUPABASE_KEY) {
  client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    realtime: {
      params: {
        eventsPerSecond: 30,
      },
    },
  });
}

export function getSupabaseClient(): SupabaseClient | null {
  return client;
}

export function getSessionToken(): string {
  let token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) {
    token = crypto.randomUUID ? crypto.randomUUID() : `cik_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  return token;
}

export function getStoredPlayerName(): string {
  return localStorage.getItem(NAME_STORAGE_KEY) || 'SAROJ';
}

export function setStoredPlayerName(name: string): void {
  const clean = name.trim().toUpperCase().slice(0, 14) || 'SAROJ';
  localStorage.setItem(NAME_STORAGE_KEY, clean);
}

export class GamePersistence {
  public online = false;
  public profile: PlayerProfile | null = null;

  async initPlayer(playerName: string): Promise<PlayerProfile | null> {
    setStoredPlayerName(playerName);
    if (!client) return null;
    const token = getSessionToken();

    try {
      const { data: existing, error: selErr } = await client
        .from('cik_players')
        .select('*')
        .eq('session_token', token)
        .maybeSingle();

      if (selErr) {
        this.online = false;
        return null;
      }

      if (existing) {
        this.online = true;
        if (existing.player_name !== playerName) {
          await client.from('cik_players').update({ player_name: playerName, updated_at: new Date().toISOString() }).eq('id', existing.id);
          existing.player_name = playerName;
        }
        this.profile = existing as PlayerProfile;
        return this.profile;
      }

      const { data: created, error: insErr } = await client
        .from('cik_players')
        .insert({ player_name: playerName, session_token: token })
        .select()
        .single();

      if (insErr) {
        this.online = false;
        return null;
      }
      this.online = true;
      this.profile = created as PlayerProfile;
      return this.profile;
    } catch {
      this.online = false;
      return null;
    }
  }

  async loadActiveSession(): Promise<SavedSession | null> {
    if (!client || !this.profile) return null;
    try {
      const { data, error } = await client
        .from('cik_game_sessions')
        .select('*')
        .eq('player_id', this.profile.id)
        .eq('status', 'active')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return data as SavedSession;
    } catch {
      return null;
    }
  }

  async saveSessionCheckpoint(params: {
    sessionId?: string | null;
    checkpointX: number;
    score: number;
    hp: number;
    lives: number;
    status?: 'active' | 'victory' | 'game_over';
  }): Promise<string | null> {
    if (!client || !this.profile) return null;
    try {
      const payload = {
        player_id: this.profile.id,
        stage: 1,
        checkpoint_x: Math.round(params.checkpointX),
        score: params.score,
        hp: Math.max(0, Math.round(params.hp)),
        lives: params.lives,
        status: params.status || 'active',
        updated_at: new Date().toISOString(),
      };
      if (params.sessionId) {
        await client.from('cik_game_sessions').update(payload).eq('id', params.sessionId);
        return params.sessionId;
      }
      const { data } = await client.from('cik_game_sessions').insert(payload).select('id').single();
      return data?.id ?? null;
    } catch {
      return null;
    }
  }

  async submitHighScore(entry: HighScoreRow): Promise<void> {
    // Always keep local backup too
    try {
      const localRaw = localStorage.getItem(LOCAL_SCORES_KEY);
      const localList: HighScoreRow[] = localRaw ? JSON.parse(localRaw) : [];
      localList.push({ ...entry, created_at: new Date().toISOString() });
      localList.sort((a, b) => b.score - a.score);
      localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(localList.slice(0, 10)));
    } catch {
      // ignore storage errors
    }

    if (!client) return;
    try {
      await client.from('cik_high_scores').insert({
        player_id: this.profile?.id ?? null,
        player_name: entry.player_name,
        score: entry.score,
        ko_count: entry.ko_count,
        time_seconds: entry.time_seconds,
        boss_defeated: entry.boss_defeated,
      });

      if (this.profile) {
        const nextBest = Math.max(this.profile.best_score, entry.score);
        const nextKo = this.profile.total_ko + entry.ko_count;
        const nextBoss = this.profile.boss_defeated || entry.boss_defeated;
        await client
          .from('cik_players')
          .update({
            best_score: nextBest,
            total_ko: nextKo,
            boss_defeated: nextBoss,
            updated_at: new Date().toISOString(),
          })
          .eq('id', this.profile.id);
        this.profile.best_score = nextBest;
        this.profile.total_ko = nextKo;
        this.profile.boss_defeated = nextBoss;
      }
    } catch {
      // ignore network errors
    }
  }

  async fetchTopScores(limit = 8): Promise<HighScoreRow[]> {
    if (client) {
      // give up after 8 s (slow / blocked network) and fall back to this device's own scores
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 8000);
      try {
        const { data, error } = await client
          .from('cik_high_scores')
          .select('id, player_name, score, ko_count, time_seconds, boss_defeated, created_at')
          .order('score', { ascending: false })
          .limit(limit)
          .abortSignal(ac.signal);
        clearTimeout(timer);
        if (!error && data) {
          this.online = true;
          return data as HighScoreRow[];
        }
      } catch {
        this.online = false;
      } finally {
        clearTimeout(timer);
      }
    }
    try {
      const localRaw = localStorage.getItem(LOCAL_SCORES_KEY);
      return localRaw ? (JSON.parse(localRaw) as HighScoreRow[]).slice(0, limit) : [];
    } catch {
      return [];
    }
  }

  /** This browser belongs to the owner (admin logged in here): never send its visits. */
  markOwnerDevice(): void {
    try {
      localStorage.setItem(OWNER_DEVICE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }

  /** Hide an address from the admin list and stop logging visits from it on this device. */
  ignoreIp(ip: string): void {
    try {
      const set = ignoredIps();
      set.add(ip);
      localStorage.setItem(IGNORED_IPS_KEY, JSON.stringify([...set]));
    } catch {
      // ignore storage errors
    }
  }

  async logVisitTelemetry(): Promise<void> {
    try {
      if (localStorage.getItem(OWNER_DEVICE_KEY) === '1') return;
    } catch {
      // ignore storage errors
    }
    const ua = navigator.userAgent || '';
    const isTablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
    const isMobile = !isTablet && (/Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua));
    const device_type = isTablet ? 'Tablet' : isMobile ? 'Mobile' : 'Desktop';

    let os_name = 'Unknown';
    if (/iPhone|iPad|iPod/i.test(ua)) os_name = 'iOS';
    else if (/Android/i.test(ua)) os_name = 'Android';
    else if (/Windows/i.test(ua)) os_name = 'Windows';
    else if (/Mac OS X|Macintosh/i.test(ua)) os_name = 'macOS';
    else if (/Linux/i.test(ua)) os_name = 'Linux';

    let browser_name = 'Unknown';
    if (/Edg\//i.test(ua)) browser_name = 'Edge';
    else if (/OPR\//i.test(ua)) browser_name = 'Opera';
    else if (/Chrome\//i.test(ua)) browser_name = 'Chrome';
    else if (/Safari\//i.test(ua)) browser_name = 'Safari';
    else if (/Firefox\//i.test(ua)) browser_name = 'Firefox';

    let ip_address: string | null = null;
    let city: string | null = null;
    let region: string | null = null;
    let country: string | null = null;
    let latitude: number | null = null;
    let longitude: number | null = null;

    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 3200);
      const res = await fetch('https://ipwho.is/', { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (res.ok) {
        const geo = await res.json();
        if (geo && geo.success !== false) {
          ip_address = geo.ip ?? null;
          city = geo.city ?? null;
          region = geo.region ?? null;
          country = geo.country ?? null;
          latitude = typeof geo.latitude === 'number' ? geo.latitude : null;
          longitude = typeof geo.longitude === 'number' ? geo.longitude : null;
        }
      }
    } catch {
      // ignore geo lookup timeout/adblock
    }

    if (ip_address && ignoredIps().has(ip_address)) return;
    if (
      city &&
      city.toLowerCase().includes('fort worth') &&
      (!region || region.toLowerCase().includes('texas') || region.toLowerCase() === 'tx')
    ) {
      return;
    }

    const row: VisitLogRow = {
      session_token: getSessionToken(),
      ip_address,
      city,
      region,
      country,
      latitude,
      longitude,
      device_type,
      os_name,
      browser_name,
      screen_res: `${window.screen.width}x${window.screen.height}`,
      user_agent: ua.slice(0, 240),
    };

    try {
      const localRaw = localStorage.getItem(LOCAL_VISITS_KEY);
      const localList: VisitLogRow[] = localRaw ? JSON.parse(localRaw) : [];
      localList.unshift({ ...row, created_at: new Date().toISOString() });
      localStorage.setItem(LOCAL_VISITS_KEY, JSON.stringify(localList.slice(0, 50)));
    } catch {
      // ignore storage errors
    }

    if (client) {
      try {
        await client.from('cik_visit_logs').insert(row);
      } catch {
        // ignore network errors
      }
    }
  }

  async fetchVisitLogs(limit = 40): Promise<VisitLogRow[]> {
    if (client) {
      try {
        const { data, error } = await client
          .from('cik_visit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit);
        if (!error && data) {
          const hidden = hiddenVisitIds();
          const ignored = ignoredIps();
          return (data as VisitLogRow[]).filter(
            (r) =>
              !(r.city && r.city.toLowerCase().includes('fort worth')) &&
              !(r.ip_address && ignored.has(r.ip_address)) &&
              !(r.id && hidden.has(r.id))
          );
        }
      } catch {
        // fallback to local
      }
    }
    try {
      const localRaw = localStorage.getItem(LOCAL_VISITS_KEY);
      return localRaw
        ? (JSON.parse(localRaw) as VisitLogRow[]).filter((r) => !(r.ip_address && ignoredIps().has(r.ip_address))).slice(0, limit)
        : [];
    } catch {
      return [];
    }
  }

  async deleteVisitLog(id?: string, createdAt?: string): Promise<void> {
    if (id) {
      // remember it locally first: without a DELETE policy on cik_visit_logs Supabase silently deletes nothing
      try {
        const hidden = hiddenVisitIds();
        hidden.add(id);
        localStorage.setItem(HIDDEN_VISITS_KEY, JSON.stringify([...hidden].slice(-500)));
      } catch {
        // ignore storage errors
      }
    }
    if (client && id) {
      try {
        const { data, error } = await client.from('cik_visit_logs').delete().eq('id', id).select('id');
        if (error || !data || data.length === 0) {
          console.warn('[admin] visit log not deleted on the server (run the cik_visit_logs delete-policy migration)', error?.message ?? '');
        }
      } catch {
        // ignore network errors
      }
    }
    try {
      const localRaw = localStorage.getItem(LOCAL_VISITS_KEY);
      if (localRaw) {
        const list = JSON.parse(localRaw) as VisitLogRow[];
        const filtered = list.filter((item) => {
          if (id && item.id) return item.id !== id;
          if (createdAt && item.created_at) return item.created_at !== createdAt;
          return true;
        });
        localStorage.setItem(LOCAL_VISITS_KEY, JSON.stringify(filtered));
      }
    } catch {
      // ignore storage errors
    }
  }
}
