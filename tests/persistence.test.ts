import { describe, expect, it } from 'vitest';
import { GamePersistence, getStoredPlayerName, setStoredPlayerName } from '../src/supabaseClient';

const row = (score: number) => ({ player_name: 'KIRAN', score, ko_count: 1, time_seconds: 60, boss_defeated: false });

describe('player name', () => {
  it('is trimmed, upper-cased and capped at 14 characters', () => {
    setStoredPlayerName('  vickey the unbeatable ');
    expect(getStoredPlayerName()).toBe('VICKEY THE UNB');
  });
  it('falls back to SAROJ when blank', () => {
    setStoredPlayerName('   ');
    expect(getStoredPlayerName()).toBe('SAROJ');
  });
});

describe('high scores with the server unreachable', () => {
  it('keeps this device\'s ten best, highest first', async () => {
    const p = new GamePersistence();
    for (const s of [500, 9000, 100, 700, 300, 800, 200, 600, 400, 1000, 50, 900]) await p.submitHighScore(row(s));
    const scores = (await p.fetchTopScores(20)).map((r) => r.score);
    expect(scores).toEqual([9000, 1000, 900, 800, 700, 600, 500, 400, 300, 200]);
    expect(await p.fetchTopScores(3)).toHaveLength(3);
  });

  it('starting a game offline does not throw', async () => {
    const p = new GamePersistence();
    expect(await p.initPlayer('MANOJ')).toBeNull();
    expect(p.online).toBe(false);
    expect(await p.loadActiveSession()).toBeNull();
  });
});
