import type { FighterId } from './types';

const STAGE_SAVE_KEY = 'cik_stage_save_v1';
export interface LocalStageSave {
  unlockedStage: 1 | 2 | 3 | 4 | 5;
  /** the stage the player was last in (Continue resumes exactly here) */
  lastStage: 1 | 2 | 3 | 4 | 5;
  fighter?: FighterId;
}

export function loadLocalStageSave(): LocalStageSave {
  try {
    const raw = localStorage.getItem(STAGE_SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalStageSave>;
      const u = Number(parsed.unlockedStage);
      const l = Number(parsed.lastStage);
      const unlockedStage = (u >= 1 && u <= 5 ? u : 1) as 1 | 2 | 3 | 4 | 5;
      const lastStage = (l >= 1 && l <= unlockedStage ? l : unlockedStage) as 1 | 2 | 3 | 4 | 5;
      const f = parsed.fighter;
      const fighter = f === 'saroj' || f === 'kiran' || f === 'striker' || f === 'khukuri' ? f : undefined;
      return { unlockedStage, lastStage, fighter };
    }
  } catch {
    // ignore storage errors
  }
  return { unlockedStage: 1, lastStage: 1 };
}

export function saveLocalStageProgress(stage: 1 | 2 | 3 | 4 | 5, fighter: FighterId): void {
  const cur = loadLocalStageSave();
  const next: LocalStageSave = {
    unlockedStage: Math.max(cur.unlockedStage, stage) as 1 | 2 | 3 | 4 | 5,
    lastStage: stage,
    fighter,
  };
  try {
    localStorage.setItem(STAGE_SAVE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
