/**
 * The on-screen d-pad and buttons (phones) as a menu controller. In a run the engine reads them directly; the page's
 * menus read them here, through the same poller as a real controller (main.ts).
 * PUNCH / JUMP choose, KICK / SPECIAL go back, II is Start.
 */
import type { GamepadInput } from './gamepad';

export type TouchAction = 'up' | 'down' | 'left' | 'right' | 'atk' | 'kick' | 'jmp' | 'spc' | 'start';

export class TouchPad {
  private held = new Set<TouchAction>();
  private fresh = new Set<TouchAction>();

  set(action: TouchAction, pressed: boolean): void {
    if (!pressed) {
      this.held.delete(action);
      return;
    }
    if (!this.held.has(action)) this.fresh.add(action);
    this.held.add(action);
  }

  /** what is held now and what was pressed since the last call (a quick tap between two frames still counts);
   *  null when nothing is */
  read(): GamepadInput | null {
    const on = (a: TouchAction) => this.held.has(a) || this.fresh.has(a);
    const hit = (a: TouchAction) => this.fresh.has(a);
    const mz = on('down') ? 1 : on('up') ? -1 : 0;
    // a menu moves one way at a time: a push that is not quite straight must not also change a value
    const mx = mz ? 0 : on('right') ? 1 : on('left') ? -1 : 0;
    const res: GamepadInput = {
      connected: true,
      brand: 'xbox',
      name: 'TOUCH',
      mx,
      mz,
      punchPressed: hit('atk'),
      kickPressed: hit('kick'),
      jumpPressed: hit('jmp'),
      specialPressed: hit('spc'),
      startPressed: hit('start'),
      confirmPressed: hit('atk') || hit('jmp'),
      backPressed: hit('kick') || hit('spc'),
      anyActive: true,
    };
    const any = this.held.size > 0 || this.fresh.size > 0;
    this.fresh.clear();
    return any ? res : null;
  }
}

export const touchPad = new TouchPad();
