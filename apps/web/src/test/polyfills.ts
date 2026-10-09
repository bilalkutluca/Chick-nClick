// jsdom has no AnimationEvent, so React would listen for `webkitAnimationEnd` instead of `animationend`.
// Must load before React, so setup.ts imports this file first.
if (!('AnimationEvent' in window)) {
  Object.defineProperty(window, 'AnimationEvent', { value: class AnimationEvent extends Event {} });
}
