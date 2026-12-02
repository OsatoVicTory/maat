// WCAG 2.2 relative-luminance contrast for every colour pair the design system uses. Run: node scripts/contrast.mjs
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const L = (h) => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const T = {
  ink: "#111111", paper: "#f5f3ee", bone: "#efece6", white: "#ffffff", muted: "#5b5852", rule: "#8a867e",
  crimson: "#df1b24", crimsonOnInk: "#ff5a61", paper70: "#b7b5b0", paper85: "#d4d2cd", crimsonText: "#c0141c", track: "#e2ded6",
  paid: "#1d6b3c", paidTint: "#e4efe6", review: "#8f4700", reviewTint: "#f6e9dc", refused: "#b3121a", refusedTint: "#f8e3e1",
  paused: "#3d3b37", pausedTint: "#e6e3dc",
};
const pairs = [
  ["ink", "paper", 4.5], ["ink", "bone", 4.5], ["ink", "white", 4.5], ["muted", "paper", 4.5], ["muted", "bone", 4.5], ["muted", "white", 4.5],
  ["paper", "ink", 4.5], ["white", "ink", 4.5], ["white", "crimson", 3, "large/bold button text only"], ["white", "crimsonText", 4.5],
  ["crimson", "paper", 3, "large display text and graphics only"], ["crimsonText", "paper", 4.5], ["crimsonText", "white", 4.5], ["crimson", "ink", 3, "rule on ink"],
  ["paid", "paper", 4.5], ["paid", "white", 4.5], ["paid", "paidTint", 4.5], ["review", "paper", 4.5], ["review", "white", 4.5], ["review", "reviewTint", 4.5],
  ["refused", "paper", 4.5], ["refused", "white", 4.5], ["refused", "refusedTint", 4.5], ["paused", "pausedTint", 4.5], ["paused", "paper", 4.5],
  ["rule", "paper", 3, "input borders, meter outline"], ["rule", "white", 3], ["ink", "track", 3, "cap wall on track"], ["paid", "track", 3, "paid bar on track"],
  ["review", "track", 3, "review bar"], ["refused", "track", 3, "refused stub"], ["crimson", "white", 3, "focus ring on white"], ["ink", "paper", 3, "focus ring (ink) on paper"],
  ["crimsonOnInk", "ink", 4.5, "small crimson text on the dark section"], ["paper70", "ink", 4.5, "footer secondary text (paper at 70%)"], ["paper85", "ink", 4.5], ["paper", "crimsonText", 4.5, "button hover"],
  ["muted", "track", 4.5, "meter label on track"],
];
let fail = 0;
for (const [a, b, need, note] of pairs) { const r = ratio(T[a], T[b]); const ok = r >= need; if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${a} ${T[a]} on ${b} ${T[b]}: ${r.toFixed(2)}:1 (needs ${need}:1)${note ? " · " + note : ""}`); }
console.log(fail ? `${fail} failing` : "all pass");
