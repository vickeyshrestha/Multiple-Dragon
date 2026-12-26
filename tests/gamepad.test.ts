import { beforeEach, describe, expect, it, vi } from 'vitest';
import { controllerDisplayName, detectControllerBrand, pollGamepad, setNintendoFlip } from '../src/gamepad';

interface FakePad { id: string; connected: boolean; mapping: string; axes: number[]; buttons: Array<{ pressed: boolean; value: number }>; timestamp: number }
let pads: Array<FakePad | null>;
let now: number;

function pad(over: Partial<FakePad> = {}): FakePad {
  return {
    id: 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)',
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    timestamp: 0,
    ...over,
  };
}
const press = (p: FakePad, i: number, on = true) => (p.buttons[i] = { pressed: on, value: on ? 1 : 0 });
const nextFrame = () => (now += 16);

beforeEach(() => {
  now = 1000;
  pads = [null];
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true });
  pollGamepad(0); // an unplugged pad clears the module's per-pad state between tests
});

describe('controller names', () => {
  it.each([
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'PlayStation 5 DualSense', 'playstation'],
    ['054c-09cc-Wireless Controller', 'PlayStation 4 DualShock 4', 'playstation'],
    ['Xbox Wireless Controller (Vendor: 045e Product: 0b13)', 'Xbox Series X|S Controller', 'xbox'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'Nintendo Switch Pro Controller', 'nintendo'],
    ['057e-2009-Pro Controller', 'Nintendo Switch Pro Controller', 'nintendo'],
    ['Pro Controller Extended Gamepad', 'Nintendo Switch Pro Controller', 'nintendo'],
    ['USB Gamepad (Vendor: 0079 Product: 0006)', 'Generic Plug & Play Gamepad', 'xbox'],
  ])('%s', (id, name, brand) => {
    expect(controllerDisplayName(id)).toBe(name);
    expect(detectControllerBrand(id)).toBe(brand);
  });
});

describe('reading a controller', () => {
  it('reports nothing for an empty slot', () => {
    expect(pollGamepad(0).connected).toBe(false);
  });

  it('a held button counts as one press', () => {
    const p = (pads[0] = pad());
    press(p, 2);
    expect(pollGamepad(0).punchPressed).toBe(true);
    nextFrame();
    expect(pollGamepad(0)).toMatchObject({ punchPressed: false, fireHeld: true });
    press(p, 2, false);
    nextFrame();
    pollGamepad(0);
    press(p, 2);
    nextFrame();
    expect(pollGamepad(0).punchPressed).toBe(true);
  });

  it('every caller in the same frame sees the same press (menu and game both poll)', () => {
    press((pads[0] = pad()), 9);
    expect(pollGamepad(0).startPressed).toBe(true);
    expect(pollGamepad(0).startPressed).toBe(true);
  });

  it('ignores stick drift, reads straight and diagonal pushes', () => {
    const p = (pads[0] = pad());
    const read = (x: number, y: number) => {
      p.axes = [x, y, 0, 0];
      nextFrame();
      const r = pollGamepad(0);
      return [r.mx, r.mz];
    };
    expect(read(0.3, 0.2)).toEqual([0, 0]);
    expect(read(1, 0.2)).toEqual([1, 0]);
    expect(read(-0.7, -0.7)).toEqual([-1, -1]);
  });

  it('remaps an Xbox pad the browser did not map (Bluetooth raw layout)', () => {
    const p = (pads[0] = pad({ mapping: '' }));
    press(p, 3); // raw X
    expect(pollGamepad(0)).toMatchObject({ punchPressed: true, kickPressed: false });
    press(p, 11); // raw Menu
    nextFrame();
    expect(pollGamepad(0).startPressed).toBe(true);
  });
});

describe('Nintendo Switch Pro Controller', () => {
  const CHROME = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';
  const tap = (id: string, mapping: string, n: number, i: number) => {
    pads = [null];
    pollGamepad(0);
    nextFrame();
    const p = (pads[0] = pad({ id, mapping, buttons: Array.from({ length: n }, () => ({ pressed: false, value: 0 })) }));
    press(p, i);
    const { punchPressed, kickPressed, jumpPressed, specialPressed, startPressed, confirmPressed, backPressed, mx, mz } = pollGamepad(0);
    const on = Object.entries({ punchPressed, kickPressed, jumpPressed, specialPressed, startPressed, confirmPressed, backPressed }).filter(([, v]) => v).map(([k]) => k.replace('Pressed', ''));
    return [...on, ...(mx || mz ? ['move'] : [])].join(' ');
  };
  // what each printed button must do, wherever the browser puts it
  const WANT = { B: 'jump back', A: 'special confirm', Y: 'punch', X: 'kick', plus: 'start', home: 'start' };
  it.each([
    ['Chrome / Edge / desktop apps', CHROME, 'standard', 18, { B: 0, A: 1, Y: 2, X: 3, plus: 9, home: 16 }],
    ['unmapped', 'Pro Controller (Vendor: 057e Product: 2009)', '', 14, { B: 0, A: 1, Y: 2, X: 3, plus: 9, home: 12 }],
    ['Safari', 'Pro Controller Extended Gamepad', 'standard', 17, { A: 0, B: 1, X: 2, Y: 3, plus: 9, home: 16 }],
  ] as Array<[string, string, string, number, Record<keyof typeof WANT, number>]>)('%s', (_n, id, mapping, n, at) => {
    for (const k of Object.keys(WANT) as Array<keyof typeof WANT>) expect([k, tap(id, mapping, n, at[k])]).toEqual([k, WANT[k]]);
  });

  it('Capture does nothing, and the buttons can be flipped by hand', () => {
    expect(tap(CHROME, 'standard', 18, 17)).toBe('');
    expect(tap('Pro Controller (Vendor: 057e Product: 2009)', '', 14, 13)).toBe('');
    setNintendoFlip(true);
    expect(tap(CHROME, 'standard', 18, 0)).toBe(WANT.A);
    setNintendoFlip(false);
  });

  it('leaves the menus of other pads as they were', () => {
    const xbox = pad().id;
    expect(tap(xbox, 'standard', 17, 0)).toBe('jump confirm');
    expect(tap(xbox, 'standard', 17, 1)).toBe('special back');
  });
});
