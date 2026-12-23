/* 테마 색: 캘린더 내 설정에서 고르면 users/{uid}.theme 에 저장되고, 이 기기에는 localStorage "theme" 로 남는다.
   캘린더·대진표가 같이 쓴다. 공유 이미지(대진표 카드·표)는 tenniszip 라임으로 고정이라 여기 색을 안 쓴다.
   applyTheme(key): 캘린더 변수(--accent …)와 대진표 변수(--ball, --p800 …)를 한꺼번에 바꾼다 */
export const THEMES = {
  lime:     { label: "라임",   accent: "#DDF77E", on: "#2F4200", text: "#6A9A10", tint: "#F3FCD6", tintFg: "#4F7A08", sh: "rgba(140, 200, 30, .5)" },
  lemon:    { label: "레몬",   accent: "#FFF38F", on: "#4A4300", text: "#9A8C14", tint: "#FFFCDF", tintFg: "#7A6C00", sh: "rgba(200, 186, 40, .45)" },
  orange:   { label: "오렌지", accent: "#FFCF9A", on: "#5A2E00", text: "#C2640F", tint: "#FFF1E2", tintFg: "#9A4E0A", sh: "rgba(230, 140, 50, .45)" },
  lavender: { label: "연보라", accent: "#DCCFFB", on: "#3A2470", text: "#7A5CC8", tint: "#F4F0FF", tintFg: "#5E43A8", sh: "rgba(140, 110, 220, .4)" },
  pink:     { label: "핑크",   accent: "#FFCCE0", on: "#6A1E3E", text: "#C2477A", tint: "#FFF0F6", tintFg: "#9A2E5C", sh: "rgba(220, 110, 160, .4)" },
  sky:      { label: "하늘",   accent: "#CBE6FF", on: "#123E66", text: "#3F7FC0", tint: "#EEF7FF", tintFg: "#2D639A", sh: "rgba(90, 150, 220, .4)" },
  mint:     { label: "민트",   accent: "#C6F0DE", on: "#0E4A35", text: "#2E9A70", tint: "#ECFBF4", tintFg: "#1F7353", sh: "rgba(60, 180, 130, .4)" },
  coral:    { label: "코랄",   accent: "#FFC9BF", on: "#6A2116", text: "#D0553F", tint: "#FFF0EC", tintFg: "#A33A28", sh: "rgba(230, 110, 90, .4)" },
  peach:    { label: "살구",   accent: "#FFDDC2", on: "#5E2F12", text: "#C07040", tint: "#FFF5EC", tintFg: "#94522A", sh: "rgba(230, 160, 110, .4)" },
  aqua:     { label: "청록",   accent: "#BDEDF0", on: "#0B4A50", text: "#1F949C", tint: "#EAFAFB", tintFg: "#16707A", sh: "rgba(50, 170, 180, .4)" },
  blue:     { label: "블루",   accent: "#CDD6FF", on: "#1E2B6E", text: "#5468D0", tint: "#F0F3FF", tintFg: "#3D4FB0", sh: "rgba(90, 110, 220, .4)" },
  lilac:    { label: "라일락", accent: "#F3D2F5", on: "#5A1D60", text: "#B24DBB", tint: "#FCF0FD", tintFg: "#8A3492", sh: "rgba(190, 100, 200, .4)" },
  sand:     { label: "모래",   accent: "#EEDFC4", on: "#4A3714", text: "#9C7A3C", tint: "#FAF5EC", tintFg: "#7A5C24", sh: "rgba(180, 150, 90, .4)" }
};
export function applyTheme(key) {
  if (!THEMES[key]) key = "lime";   // 없어진 테마(그레이)를 골랐던 사람은 라임으로
  const t = THEMES[key], r = document.documentElement.style, set = (ks, v) => ks.forEach(k => r.setProperty(k, v));
  set(["--accent", "--ball", "--p200", "--p400", "--s200"], t.accent);
  set(["--on", "--p800"], t.on);
  set(["--accent-text", "--court", "--p600"], t.text);
  set(["--tint", "--p50", "--p100", "--s50", "--s100"], t.tint);
  set(["--tint-fg", "--courtInk", "--s700"], t.tintFg);
  set(["--fab-sh"], t.sh);
  try { localStorage.setItem("theme", key); } catch (e) {}
}
export function savedTheme() { try { return localStorage.getItem("theme"); } catch (e) { return null; } }
{ const t = savedTheme(); if (t) applyTheme(t); }
