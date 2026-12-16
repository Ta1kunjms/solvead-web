"use client";

import { useSyncExternalStore } from "react";

/** Touch screens up to this width get the portrait map when held upright. */
const MOBILE_BREAKPOINT = 1024;

function subscribe(onChange: () => void) {
  window.addEventListener("resize", onChange);
  window.addEventListener("orientationchange", onChange);
  return () => {
    window.removeEventListener("resize", onChange);
    window.removeEventListener("orientationchange", onChange);
  };
}

const isTouch = () => window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
const zero = () => 0;

/** Screen size for the map. The server renders as "not a phone"; React updates it right after loading. */
export function useViewport() {
  const viewportWidth = useSyncExternalStore(subscribe, () => window.innerWidth, zero);
  const viewportHeight = useSyncExternalStore(subscribe, () => window.innerHeight, zero);
  const isMobilePortrait = useSyncExternalStore(
    subscribe,
    () => isTouch() && window.innerWidth <= MOBILE_BREAKPOINT && window.innerHeight > window.innerWidth,
    () => false,
  );
  return { viewportWidth, viewportHeight, isMobilePortrait };
}
