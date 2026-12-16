/** Where each level sits on the home map art, as a share of the map's width and height. */
export const LEVEL_POSITIONS = [
  { level: 1, left: "22%", top: "44%" },
  { level: 2, left: "20%", top: "56%" },
  { level: 3, left: "26%", top: "66%" },
  { level: 4, left: "35%", top: "65%" },
  { level: 5, left: "44%", top: "65%" },
  { level: 6, left: "50%", top: "76%" },
  { level: 7, left: "56%", top: "68%" },
  { level: 8, left: "62%", top: "60%" },
  { level: 9, left: "67%", top: "58%" },
  { level: 10, left: "73%", top: "52%" },
  { level: 11, left: "79%", top: "43%" },
  { level: 12, left: "86%", top: "38%" },
  { level: 13, left: "80%", top: "26%" },
  { level: 14, left: "71%", top: "21%" },
  { level: 15, left: "60%", top: "12%" },
];

/**
 * CSS size of a level PNG: 10.8% of the map's width, within limits. The map is as wide as the
 * screen, except in portrait where it is wider and pans (pass that width in px).
 */
export function levelIconSize(portraitMapWidth?: number) {
  const ideal = portraitMapWidth ? `${Math.round(portraitMapWidth * 0.108)}px` : "10.8vw";
  return `clamp(80px, ${ideal}, 140px)`;
}
