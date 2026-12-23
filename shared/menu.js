/* 오른쪽 위 ☰ 메뉴: 서비스끼리 옮겨 다니기 + 내 설정 + 사용법. 캘린더·대진표가 같이 쓴다.
   대진표는 shared/ui.css 를 안 불러서, 모양(CSS)을 여기서 한 번 넣는다. 값은 tokens.css 와 같게.
   mountMenu({ cur, slot, me, onMe, onGuide, news, badge, onGo })
   - cur: 지금 서비스 id ('cal' | 'bracket' | 'rec'). 한 페이지에서 바뀌면 함수로 준다
   - slot: ☰ 버튼을 넣을 요소 (맨 끝에 붙는다)
   - me(): { name, email, photo } 또는 null(로그인 안 함)
   - onMe(): 이름 줄을 눌렀을 때 (내 설정)
   - onGuide(): 사용법 (없으면 줄을 안 보인다)
   - news(): 내 정보에 새 소식(받은 친구 요청, 새로 맺은 친구)이 있으면 true → 빨간 점. 바뀌면 돌려받은 mark() 를 부른다
   - badge(id): 그 서비스 줄에 빨간 점을 찍을지 (사람 구하기: 답할 신청이 있을 때)
   - onGo(id): 페이지를 옮기지 않고 바로 바꿀 수 있으면 바꾸고 true */
const I = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  ham: I('<path d="M4 7h16M4 12h16M4 17h16"/>', 2.2),
  x: I('<path d="M6 6l12 12M18 6 6 18"/>', 2.2),
  chev: I('<path d="m9 5 7 7-7 7"/>', 2.6),
  cal: I('<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3.2v3.6M16 3.2v3.6M3.5 10h17"/>', 1.9),
  bracket: I('<path d="M7 4h10v5.5a5 5 0 0 1-10 0z"/><path d="M7 6.5H4.5v1a3.5 3.5 0 0 0 3.2 3.5M17 6.5h2.5v1a3.5 3.5 0 0 1-3.2 3.5M12 14.5v5M8.5 20h7"/>', 1.9),
  book: I('<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  home: I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
};
const BALL = '<svg class="ball" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.25" fill="#D5E36B"/><path d="M2.6 3.2C5.3 5 5.3 11 2.6 12.8M13.4 3.2C10.7 5 10.7 11 13.4 12.8" fill="none" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"/></svg>';
export const SERVICES = [
  { id: "cal", emoji: "📅", name: "테니스 캘린더", sub: "일정 · 참석자 · 정산", href: "/cal/" },
  { id: "bracket", emoji: "🎾", name: "테니스 대진표", sub: "대진 짜기 · 점수 · 순위", href: "/bracket/" },
  { id: "rec", emoji: "🙋", name: "사람 구하기", sub: "빈자리 구하기 · 신청하기", href: "/cal/?go=rec" },
];
const CSS = `
.mn-btn,.mn-btn:hover{width:40px;height:40px;border:0;background:none;color:#1F2329;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-right:-8px;flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.mn-btn svg{width:26px;height:26px}
.mn-btn.new{position:relative}.mn-btn.new::after{content:'';position:absolute;top:7px;right:4px;width:8px;height:8px;border-radius:50%;background:#E5484D}
.mn .mn-me b i{width:8px;height:8px;border-radius:50%;background:#E5484D;flex:none;margin-left:4px}
.mn-dim{position:fixed;inset:0;z-index:1000;background:rgba(31,35,41,.35);opacity:0;transition:opacity .2s}
.mn{position:fixed;top:0;right:0;bottom:0;width:72%;max-width:340px;z-index:1001;background:#fff;border-radius:20px 0 0 20px;
  padding:calc(env(safe-area-inset-top,0px) + 16px) 24px calc(env(safe-area-inset-bottom,0px) + 24px);box-sizing:border-box;
  display:flex;flex-direction:column;gap:32px;overflow-y:auto;transform:translateX(100%);transition:transform .22s ease;
  font-family:"Noto Sans KR",-apple-system,"Apple SD Gothic Neo",system-ui,sans-serif;letter-spacing:-.01em;color:#1F2329}
.mn.on{transform:none}.mn-dim.on{opacity:1}
.mn button{font-family:inherit}
.mn .mn-top{display:flex;align-items:flex-start;gap:8px}
.mn .mn-me{flex:1;min-width:0;display:grid;gap:4px;height:auto;padding:4px 0;border:0;background:none;text-align:left;cursor:pointer;color:#1F2329;border-radius:0;white-space:normal}
.mn .mn-me b{font-size:20px;font-weight:700;display:flex;align-items:center;gap:2px;min-width:0}
.mn .mn-me b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mn .mn-me b svg{width:18px;height:18px;color:#A9AFB8;flex:none}
.mn .mn-me small{font-size:12px;font-weight:400;color:#A9AFB8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mn .mn-x{width:40px;height:40px;margin:-4px -10px 0 0;border:0;background:none;color:#1F2329;display:grid;place-items:center;padding:0;cursor:pointer;flex:none}
.mn .mn-x svg{width:24px;height:24px}
.mn .mn-sec{display:grid;gap:4px}
.mn .mn-lb{font-size:12px;font-weight:500;color:#A9AFB8;margin-bottom:8px}
.mn .mn-sec a{display:flex;align-items:center;gap:14px;padding:8px 0;color:#1F2329;text-decoration:none;font-size:16px;font-weight:700}
.mn .mn-sec a i{width:36px;height:36px;border-radius:11px;background:#F3F4F6;display:grid;place-items:center;flex:none;font-style:normal;font-size:19px;line-height:1}
.mn .mn-sec a.on i{background:var(--tint,#F3FCD6)}
.mn .mn-sec a.on::after{content:'지금';font-size:11px;font-weight:700;color:var(--tint-fg,#4F7A08);background:var(--tint,#F3FCD6);border-radius:999px;padding:2px 8px}
.mn .mn-sec a u{width:8px;height:8px;border-radius:50%;background:#E5484D;flex:none;margin-left:-6px}
.mn .mn-foot{margin-top:auto;display:flex;gap:16px}
.mn .mn-foot a,.mn .mn-foot button{display:inline-flex;align-items:center;gap:6px;height:auto;padding:4px 0;border:0;background:none;font-size:12px;font-weight:500;color:#6B7280;text-decoration:none;cursor:pointer;border-radius:0}
.mn .mn-foot svg{width:16px;height:16px}
`;
let styled = false;
export function mountMenu({ cur, slot, me, onMe, onGuide, news, badge, onGo }) {
  const now = () => typeof cur === "function" ? cur() : cur, dot = id => !!(badge && badge(id));
  if (!styled) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); styled = true; }
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "mn-btn"; btn.id = "mnBtn"; btn.setAttribute("aria-label", "메뉴"); btn.innerHTML = IC.ham;
  slot.appendChild(btn);
  let dim = null, box = null;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function close() {
    if (!box) return;
    const d = dim, b = box; dim = box = null;
    d.classList.remove("on"); b.classList.remove("on");
    setTimeout(() => { d.remove(); b.remove(); }, 230);
    document.removeEventListener("keydown", onKey);
  }
  const onKey = e => { if (e.key === "Escape") close(); };
  function open() {
    if (box) return;
    const u = me && me();
    dim = document.createElement("div"); dim.className = "mn-dim";
    box = document.createElement("nav"); box.className = "mn"; box.setAttribute("aria-label", "메뉴");
    box.innerHTML = `<div class="mn-top"><button type="button" class="mn-me"><b><span>${u ? esc(u.name || "내 계정") + "님" : "내 설정"}</span>${IC.chev}${news && news() ? '<i role="img" aria-label="새 친구 소식"></i>' : ""}</b><small>${u ? esc(u.email || "") : "로그인하지 않았어요"}</small></button><button type="button" class="mn-x" aria-label="닫기">${IC.x}</button></div>
<div class="mn-sec"><div class="mn-lb">서비스</div>
${SERVICES.map(s => `<a href="${s.href}" data-s="${s.id}" class="${s.id === now() ? "on" : ""}"${s.id === now() ? ' aria-current="page"' : ""}><i>${s.emoji}</i>${s.name}${dot(s.id) ? '<u role="img" aria-label="새 신청"></u>' : ""}</a>`).join("")}
</div>
<div class="mn-foot">${onGuide ? `<button type="button" data-k="guide">${IC.book}사용법</button>` : ""}<a href="/">${IC.home}tenniszip 처음 화면</a></div>`;
    document.body.append(dim, box);
    dim.addEventListener("click", close);
    box.querySelector(".mn-x").addEventListener("click", close);
    box.querySelector(".mn-me").addEventListener("click", () => { close(); onMe && onMe(); });
    const g = box.querySelector('[data-k="guide"]'); if (g) g.addEventListener("click", () => { close(); onGuide(); });
    box.querySelectorAll(".mn-sec a").forEach(a => a.addEventListener("click", e => { if (a.classList.contains("on") || onGo && onGo(a.dataset.s)) { e.preventDefault(); close(); } }));
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => requestAnimationFrame(() => { dim && dim.classList.add("on"); box && box.classList.add("on"); }));
  }
  btn.addEventListener("click", open);
  const mark = () => btn.classList.toggle("new", !!(news && news()) || SERVICES.some(s => dot(s.id)));
  return { open, close, btn, mark };
}
