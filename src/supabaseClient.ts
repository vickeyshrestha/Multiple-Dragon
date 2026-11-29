import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { HighScoreRow, PlayerProfile, SavedSession } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

const TOKEN_STORAGE_KEY = 'cik_session_token';
const NAME_STORAGE_KEY = 'cik_player_name';
const LOCAL_SCORES_KEY = 'cik_local_high_scores';

let client: SupabaseClient | null = null;
if (SUPABASE_URL && SUPABASE_KEY) {
  client = createClient(SUPABASE_URL, SUPABASE_KEY);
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
      try {
        const { data, error } = await client
          .from('cik_high_scores')
          .select('id, player_name, score, ko_count, time_seconds, boss_defeated, created_at')
          .order('score', { ascending: false })
          .limit(limit);
        if (!error && data) {
          this.online = true;
          return data as HighScoreRow[];
        }
      } catch {
        this.online = false;
      }
    }
    try {
      const localRaw = localStorage.getItem(LOCAL_SCORES_KEY);
      return localRaw ? (JSON.parse(localRaw) as HighScoreRow[]).slice(0, limit) : [];
    } catch {
      return [];
    }
  }
}
