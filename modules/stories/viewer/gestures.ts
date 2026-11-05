type Touch = { nativeEvent: { pageX: number } };
type Movement = { dx: number; dy: number; vy: number };
type Controls = { now: () => number; width: () => number; left?: () => number; hold: (value: boolean) => void; translate: (value: number) => void; reset: () => void; close: () => void; move: (direction: -1 | 1) => void };
export function viewerGestures(io: Controls) {
  let started = 0;
  return {
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { started = io.now(); io.hold(true); },
    onPanResponderMove: (_: Touch, movement: Movement) => { if (movement.dy > 0) io.translate(movement.dy); },
    onPanResponderRelease: (event: Touch, movement: Movement) => {
      io.hold(false);
      if (movement.dy > 100 || (movement.dy > 35 && movement.vy > .8)) { io.close(); return; }
      io.reset();
      if (Math.abs(movement.dx) > 50 && Math.abs(movement.dx) > Math.abs(movement.dy) * 1.4) {
        io.move(movement.dx < 0 ? 1 : -1);
        return;
      }
      if (Math.abs(movement.dx) < 18 && Math.abs(movement.dy) < 18 && io.now() - started < 250) io.move(event.nativeEvent.pageX - (io.left?.() ?? 0) < io.width() * .35 ? -1 : 1);
    },
    onPanResponderTerminate: () => { io.hold(false); io.reset(); },
  };
}
