export type CaptureMode = 'normal' | 'boomerang' | 'hands-free' | 'timer';
export type CaptureSpeed = .5 | 1 | 2;
export type CameraRecipe = Readonly<{ mode: 'video' | 'boomerang'; speed: CaptureSpeed }>;
export type CameraCapabilities = Readonly<{ version: 1; boomerang: boolean; speeds: readonly CaptureSpeed[]; fps: 30 }>;
export const MODE_LABELS: Record<CaptureMode, string> = { normal: 'Normal', boomerang: 'Boomerang', 'hands-free': 'Eller Serbest', timer: 'Zamanlayıcı' };
export const cameraModes = (boomerang: boolean): CaptureMode[] => boomerang ? ['normal', 'boomerang', 'hands-free', 'timer'] : ['normal', 'hands-free', 'timer'];
export function validateRecipe(recipe: CameraRecipe): void {
  if (!['video','boomerang'].includes(recipe.mode) || ![.5,1,2].includes(recipe.speed) || recipe.mode === 'boomerang' && recipe.speed !== 1) throw new Error('Geçersiz kamera video modu.');
}
export function captureLimit(mode: CaptureMode, speed: CaptureSpeed): number { return mode === 'boomerang' ? 2 : speed === .5 ? 30 : 60; }
export function swipeMode(current: CaptureMode, dx: number, dy: number, available: readonly CaptureMode[]): CaptureMode {
  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.4) return current;
  return available[Math.max(0, Math.min(available.length - 1, available.indexOf(current) + (dx < 0 ? 1 : -1)))] ?? current;
}
export function parseCameraCapabilities(value: unknown): CameraCapabilities | null {
  const v = value as CameraCapabilities;
  return v?.version === 1 && v.boomerang === true && v.fps === 30 && Array.isArray(v.speeds) && v.speeds.length === 3 && [.5,1,2].every(speed => v.speeds.includes(speed as CaptureSpeed)) ? v : null;
}
// Deadline-based: delayed JS ticks never extend a countdown or fire a cancelled capture.
export function createCameraCountdown(deps: { now?: () => number; schedule?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>; clear?: (id: ReturnType<typeof setTimeout>) => void; onTick: (seconds: number | null) => void; onFire: () => void }) {
  let timer: ReturnType<typeof setTimeout> | undefined, generation = 0, running = false;
  const now = deps.now ?? Date.now;
  const cancel = () => { generation++; running = false; if (timer !== undefined) (deps.clear ?? clearTimeout)(timer); timer = undefined; deps.onTick(null); };
  return {
    get running() { return running; }, cancel,
    start(seconds: 3 | 10) {
      if (running) return;
      running = true; const token = ++generation, deadline = now() + seconds * 1000;
      const tick = () => {
        if (!running || token !== generation) return;
        const remaining = Math.max(0, Math.ceil((deadline - now()) / 1000));
        if (!remaining) { running = false; timer = undefined; deps.onTick(null); deps.onFire(); return; }
        deps.onTick(remaining); timer = (deps.schedule ?? setTimeout)(tick, Math.min(100, deadline - now()));
      }; tick();
    },
  };
}
