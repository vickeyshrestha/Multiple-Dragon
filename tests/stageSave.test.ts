import { describe, expect, it } from 'vitest';
import { loadLocalStageSave, saveLocalStageProgress } from '../src/stageSave';

const KEY = 'cik_stage_save_v1'; // changing this key would wipe every player's progress

describe('stage progress (Continue)', () => {
  it('starts at stage 1 with no save', () => {
    expect(loadLocalStageSave()).toEqual({ unlockedStage: 1, lastStage: 1 });
  });

  it('remembers the stage and the fighter', () => {
    saveLocalStageProgress(3, 'khukuri');
    expect(loadLocalStageSave()).toEqual({ unlockedStage: 3, lastStage: 3, fighter: 'khukuri' });
  });

  it('replaying an earlier stage keeps later stages unlocked', () => {
    saveLocalStageProgress(4, 'saroj');
    saveLocalStageProgress(2, 'kiran');
    expect(loadLocalStageSave()).toEqual({ unlockedStage: 4, lastStage: 2, fighter: 'kiran' });
  });

  it.each(['not json', '{"unlockedStage":99,"lastStage":-1,"fighter":"nobody"}', 'null'])('survives a damaged save: %s', (raw) => {
    localStorage.setItem(KEY, raw);
    const save = loadLocalStageSave();
    expect(save.unlockedStage).toBe(1);
    expect(save.lastStage).toBe(1);
    expect(save.fighter).toBeUndefined();
  });

  it('never resumes past the unlocked stage', () => {
    localStorage.setItem(KEY, '{"unlockedStage":2,"lastStage":5}');
    expect(loadLocalStageSave().lastStage).toBe(2);
  });
});
