import { beforeEach, describe, expect, it, vi } from 'vitest';
import { controllerDisplayName, detectControllerBrand, pollGamepad } from '../src/gamepad';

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
