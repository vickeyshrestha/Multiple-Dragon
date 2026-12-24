/**
 * Pre-warm the live 3D vehicles and props a stage will show: once each model has loaded, draw it once off screen
 * (2x2 canvas) through its real draw path, so its WebGL context, shaders and textures are ready before it rolls in.
 * The first real frame then costs no more than any other (no "hitch" as it appears).
 */

import { acquireTankRig, drawTank3D, releaseTankRig, tankModelReady, tankModelSettled } from './tank3d';
import { drawMachine3D, machineModelReady, machineModelSettled, type MachineKind } from './heavyMachine3d';
import { drawPoliceTruck3D, policeTruckReady, policeTruckSettled } from './policeTruck3d';
import { chickenModelReady, chickenModelSettled, drawChicken3D } from './chicken3d';

type Job = { settled: () => boolean; ready: () => boolean; draw: (ctx: CanvasRenderingContext2D) => void };

let ctx2: CanvasRenderingContext2D | null = null;
let timer: number | null = null;
const jobs: Job[] = [];

function scratch(): CanvasRenderingContext2D | null {
  if (!ctx2) {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    ctx2 = c.getContext('2d');
  }
  return ctx2;
}

function tick(): void {
  // one job per tick, spread out
  const i = jobs.findIndex((j) => j.settled());
  if (i < 0) {
    if (!jobs.length && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
    return;
  }
  const j = jobs.splice(i, 1)[0];
  const c = scratch();
  if (!c || !j.ready()) return;
  try {
    j.draw(c);
  } catch (err) {
    console.warn('[warm3d] warm-up draw failed', err);
  }
}

function add(job: Job): void {
  jobs.push(job);
  if (timer === null) timer = window.setInterval(tick, 400);
}

/** queue the warm-ups for this stage's live 3D vehicles (their models are loaded by the stage setup) */
export function warmStageVehicles(stage: number): void {
  if (stage === 2 || stage === 4) {
    add({
      settled: tankModelSettled,
      ready: tankModelReady,
      draw: (c) => {
        const rig = acquireTankRig();
        if (!rig) return;
        drawTank3D(c, rig, { screenX: 0, groundY: 0, hullPx: 300, heading: 0, aimYaw: 0, pitch: 0 });
        releaseTankRig(rig);
      },
    });
  }
  const machine: MachineKind | null = stage === 1 ? 'excavator' : stage === 2 ? 'truck' : null;
  if (machine) {
    add({
      settled: () => machineModelSettled(machine),
      ready: () => machineModelReady(machine),
      draw: (c) => void drawMachine3D(c, machine, { screenX: 0, groundY: 0, lenPx: 300, heading: 0, wheelSpin: 0 }),
    });
  }
  if (stage === 5) {
    add({
      settled: policeTruckSettled,
      ready: policeTruckReady,
      draw: (c) => void drawPoliceTruck3D(c, { screenX: 0, groundY: 0, lenPx: 300, heading: 0, aimYaw: 0, wheelSpin: 0 }),
    });
  }
  if (stage === 4) {
    add({
      settled: chickenModelSettled,
      ready: chickenModelReady,
      draw: (c) => {
        for (const kind of ['rooster', 'hen'] as const) {
          drawChicken3D(c, { kind, screenX: 0, groundY: 0, heightPx: 60, yaw: 0, pitch: 0, roll: 0, hopPx: 0, azimuth: 0, elevation: 0.3 });
        }
      },
    });
  }
}
