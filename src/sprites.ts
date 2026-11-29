import { EnemyState, EnemyType, PlayerState } from './types';

export class SpriteBank {
  private images = new Map<string, HTMLImageElement>();
  public loaded = false;

  async loadAll(): Promise<void> {
    const files: string[] = ['enemy_01_punch.png', 'saroj_air_punch.png'];
    for (let i = 1; i <= 19; i++) files.push(`saroj_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 8; i++) files.push(`saroj_fwd_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 7; i++) files.push(`saroj_back_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 9; i++) files.push(`vickey_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 9; i++) files.push(`enemy_${String(i).padStart(2, '0')}.png`);
    for (let i = 1; i <= 39; i++) files.push(`exp_${String(i).padStart(2, '0')}.png`);

    const propFiles = [
      'props/prop_momo.png',
      'props/prop_momo_plate.png',
      'props/prop_chiya.png',
      'props/prop_tandoori.png',
      'props/prop_crate.png',
      'props/prop_rupee.png',
      'props/prop_gold.png',
      'police/carmove.png',
      'police/carStop.png',
      'police/cop1.png',
      'police/cop2.png',
      'police/cop3.png',
      'police/cop4.png',
      'police/cop5.png',
      'police/cop6.png',
      'police/cop7.png',
      'police/police_wheel_01.png',
      'police/police_wheel_02.png',
      'police/police_wheel_03.png',
      'police/police_wheel_04.png',
      'police/police_cop_01.png',
      'police/police_cop_02.png',
      'police/police_cop_03.png',
      'police/police_cop_04.png',
      'police/police_fire_01.png',
      'police/police_fire_02.png',
      'police/police_cop_close.png',
      'police/police_rocket_01.png',
      'police/police_rocket_02.png',
      'police/police_smoke.png',
    ];
    files.push(...propFiles);

    await Promise.all(
      files.map(
        (fname) =>
          new Promise<void>((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              this.images.set(fname, img);
              resolve();
            };
            img.onerror = () => reject(new Error(`Failed to load sprite: ${fname}`));
            img.src = `/sprites/${fname}`;
          })
      )
    );
    this.loaded = true;
  }

  get(fname: string): HTMLImageElement | undefined {
    return this.images.get(fname);
  }

  getPlayerFrame(state: PlayerState, animTime: number, isAirborne: boolean, vy = 0): string {
    if (state === 'airAttack') {
      return animTime < 0.12 ? 'saroj_09.png' : 'saroj_07.png';
    }
    if (state === 'airPunch') {
      return 'saroj_air_punch.png';
    }
    if (isAirborne && !['falling', 'hurt', 'down'].includes(state)) {
      return vy < -120 ? 'saroj_09.png' : 'saroj_10.png';
    }
    switch (state) {
      case 'idle':
        return 'saroj_01.png';
      case 'walk': {
        const idx = (Math.floor(animTime * 12) % 8) + 1;
        return `saroj_fwd_${String(idx).padStart(2, '0')}.png`;
      }
      case 'punch1':
        return 'saroj_05.png';
      case 'punch2':
        return 'saroj_06.png';
      case 'punch3': {
        const seq = ['saroj_11.png', 'saroj_12.png'];
        return seq[Math.min(seq.length - 1, Math.floor(animTime * 10))];
      }
      case 'kick': {
        const seq = ['saroj_07.png', 'saroj_08.png'];
        return seq[Math.min(seq.length - 1, Math.floor(animTime * 9))];
      }
      case 'special': {
        const seq = ['saroj_08.png', 'saroj_12.png', 'saroj_07.png'];
        return seq[Math.floor(animTime * 14) % seq.length];
      }
      case 'hurt':
        return Math.floor(animTime * 10) % 2 === 0 ? 'saroj_14.png' : 'saroj_16.png';
      case 'falling':
        return animTime < 0.2 ? 'saroj_17.png' : 'saroj_18.png';
      case 'down':
        return 'saroj_19.png';
      case 'recovery':
        return animTime < 0.18 ? 'saroj_15.png' : 'saroj_13.png';
    }
  }

  getEnemyFrame(type: EnemyType, state: EnemyState, animTime: number): string {
    if (type === 'vickey') {
      switch (state) {
        case 'idle':
        case 'walk':
          return Math.floor(animTime * 5) % 2 === 0 ? 'vickey_01.png' : 'vickey_05.png';
        case 'windup':
          return 'vickey_04.png';
        case 'punch':
          return animTime < 0.14 ? 'vickey_02.png' : 'vickey_03.png';
        case 'slam':
          return animTime < 0.28 ? 'vickey_04.png' : 'vickey_03.png';
        case 'charge':
          return Math.floor(animTime * 10) % 2 === 0 ? 'vickey_03.png' : 'vickey_02.png';
        case 'hurt':
          return Math.floor(animTime * 8) % 2 === 0 ? 'vickey_07.png' : 'vickey_06.png';
        case 'falling':
          return 'vickey_08.png';
        case 'down':
          return 'vickey_09.png';
      }
    }

    if (type === 'thug1') {
      // Olive Jacket Enforcer — consistent single actor & shirt across all states
      switch (state) {
        case 'idle':
          return 'exp_29.png';
        case 'walk':
          return Math.floor(animTime * 6) % 2 === 0 ? 'exp_29.png' : 'exp_06.png';
        case 'windup':
          return 'exp_06.png';
        case 'punch':
          return animTime < 0.15 ? 'exp_05.png' : 'exp_30.png';
        case 'hurt':
        case 'falling':
          return 'exp_07.png';
        case 'down':
          return 'exp_14.png';
        default:
          return 'exp_29.png';
      }
    }

    if (type === 'thug2') {
      // Heavyweight Hoodie — 100% photorealistic 4-frame walk + attack + dead from expanded sheet
      switch (state) {
        case 'idle':
          return 'exp_16.png';
        case 'walk': {
          const seq = ['exp_17.png', 'exp_18.png', 'exp_19.png', 'exp_18.png'];
          return seq[Math.floor(animTime * 8) % seq.length];
        }
        case 'windup':
          return 'exp_21.png';
        case 'punch':
          return 'exp_20.png';
        case 'hurt':
        case 'falling':
          return 'exp_11.png';
        case 'down':
          return 'exp_31.png';
        default:
          return 'exp_16.png';
      }
    }

    // thug3: Black Leather Jacket Enforcer — consistent single actor (enemy_07/08/09)
    switch (state) {
      case 'idle':
      case 'windup':
        return 'enemy_07.png';
      case 'walk':
        return Math.floor(animTime * 6.5) % 2 === 0 ? 'enemy_07.png' : 'enemy_08.png';
      case 'punch':
        return 'enemy_08.png';
      case 'hurt':
      case 'falling':
        return 'enemy_07.png';
      case 'down':
        return 'enemy_09.png';
      default:
        return 'enemy_07.png';
    }
  }
}
