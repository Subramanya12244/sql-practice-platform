/** Motion Studio: the one motion configuration. Import from "../lib/motion-studio". See docs/DATAFORGE_MOTION_SYSTEM.md. */
export * from "./types";
export { computeMotionConfig, getMotionConfig, motionEffectOn, POINTER_EFFECTS, STATIC_MOTION_CONFIG, subscribeMotionConfig, useMotionConfig } from "./config";
export type { MotionConfigDetail, MotionReasons } from "./config";
export { applyMotionToRoot, fxAttr, installMotionRootSync, kebab, motionRootAttributes, MOTION_ATTR } from "./rootSync";
export { EFFECT_KEYS, effectsMatchProfile, LEGACY_REDUCE_KEY, MOTION_CHANGE_EVENT, MOTION_PROFILES, MOTION_SPEEDS, MOTION_STORAGE_KEY, migrateMotionPrefs, parseMotionPrefs, prefsForProfile, previousMotionProfile, readMotionPrefs, resetMotionPrefs, setMotionEffect, setMotionProfile, setMotionReduced, setMotionSpeed, writeMotionPrefs } from "./store";
export { isLowEndDevice, isLowEndHints, systemReduces } from "./env";
export { MOTION_PREPAINT_SNIPPET } from "./prepaint";
