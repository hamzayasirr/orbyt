import type { Transition, Variants } from "motion/react";

/**
 * Centralized motion durations and curves aligned with the Applio-inspired
 * crisp, non-bouncy interaction system.
 */
export const MOTION_DURATION = {
  micro: 0.15,
  standard: 0.22,
  panel: 0.26,
  entrance: 0.36,
} as const;

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const STANDARD_TRANSITION: Transition = {
  duration: MOTION_DURATION.standard,
  ease: MOTION_EASE,
};

export const ENTRANCE_TRANSITION: Transition = {
  duration: MOTION_DURATION.entrance,
  ease: MOTION_EASE,
};

export const PANEL_TRANSITION: Transition = {
  duration: MOTION_DURATION.panel,
  ease: MOTION_EASE,
};

export const TACTILE_SPRING: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 34,
  mass: 0.8,
};

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: ENTRANCE_TRANSITION,
  },
};

export const fadeInDown: Variants = {
  hidden: { opacity: 0, y: -6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: STANDARD_TRANSITION,
  },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: STANDARD_TRANSITION,
  },
};

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.03,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: STANDARD_TRANSITION,
  },
};

export const panelReveal: Variants = {
  hidden: { opacity: 0, scale: 0.98, y: 4 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: PANEL_TRANSITION,
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 4,
    transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASE },
  },
};
