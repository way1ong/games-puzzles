// Does the game run as an installed app (opened from its icon) rather than in a browser's tab?
export function installed(): boolean {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || window.matchMedia('(display-mode: standalone)').matches;
}
