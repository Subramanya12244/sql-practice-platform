/** Phase 4 animation foundation. Import from "../lib/anim". Nothing here pulls GSAP into the entry chunk: see gsapLoader.ts. */
export { CINEMATIC, CINEMATIC_EASE, CINEMATIC_LIMITS, cinematicStaggerMs, sec } from "./tokens";
export type { CinematicSpeed } from "./tokens";
export { MOTION_ATTR, canAnimateNow, isLowEndDevice, isLowEndHints, isMotionReduced, subscribeMotionPref, syncRootMotionAttribute, useReducedMotionGate } from "./motionGate";
export type { MotionGate } from "./motionGate";
export { createGsapLoader, loadGsap, peekGsap } from "./gsapLoader";
export type { GsapCore, GsapKit, GsapLoader, ScrollTriggerPlugin } from "./gsapLoader";
export { createScene, useGsapContext } from "./useGsapContext";
export type { GsapContextOptions, Scene } from "./useGsapContext";
export { isHeavyWorkBusy, markHeavyWork, useHeavyWorkBusy } from "./heavyWork";
export { observeActive, useInViewActive } from "./visibility";
export { drivesDepth, tiltFromPoint, usePointerDepth } from "./usePointerDepth";
export type { DepthState, PointerDepth } from "./usePointerDepth";
export { joinSplit, pieceCount, splitText } from "./splitText";
export type { SplitMode, SplitPiece, SplitWord } from "./splitText";
export { isPipelineKey, nextPipelineId } from "./pipelineNav";
export type { PipelineKey } from "./pipelineNav";
export { stickerRotation } from "./stickerRotation";
export { useSplitReveal } from "./useSplitReveal";
