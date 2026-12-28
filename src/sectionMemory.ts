/**
 * iPhone memory: Safari kills (and reloads) a tab that holds too much, and every finished section used to keep its
 * art for the whole session. When a jet / run & gun section ends its sheets, baked frames and panorama are let go;
 * each comes back by itself (its ensure...Assets call) if that section is played again. Computers keep everything.
 */
import { releaseShmupArt } from './shmupStage';
import { releaseSideShmupArt } from './sideShmupStage';
import { releaseContraStageArt } from './contraStage';
import { releaseContraArt } from './contraArt';
import { releaseDinoFrames } from './dino3d';
import { releasePanorama } from './photoPanorama';

export function releaseSectionArt(kind: '1-2' | '2-2' | '3-1'): void {
  try {
    if (kind === '1-2') {
      releaseShmupArt();
    } else if (kind === '2-2') {
      releaseContraStageArt();
      releaseContraArt();
      releaseDinoFrames();
    } else {
      releaseSideShmupArt();
      releasePanorama();
    }
  } catch {
    /* only a memory saving: never stop the game for it */
  }
}
