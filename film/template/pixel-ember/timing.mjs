// One clock for the picture, the sounds and lint, in frames at 30 a second. Each name is the frame that thing starts on.
export const FPS = 30;
export const F = Object.freeze({
  hook: 4, hookStill: 42, resolve: 59, checker: 64, reveal: 78,
  wide: 94, push: 126, cut: 130, actionLock: 134, cursor: 146, press: 166,
  release: 170, move: 174, lock: 194, proof: 218,
  exit: 252, plate: 262, clear: 278, payoff: 294, latch: 316, finalStill: 332, end: 347,
});
export const wordFrames = (text, start) => text.split(' ').map((_, i) => start + i * 3);
