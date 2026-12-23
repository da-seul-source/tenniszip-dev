/* tenniszip 공통 화면 도우미. 모양은 /shared/ui.css */

/* 글자를 HTML 에 넣을 때 꼭 거친다 */
export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
export function el(id) { return document.getElementById(id); }

/* 아래에 잠깐 뜨는 알림. warn 이면 빨간색, 조금 더 오래 */
let toastTimer = null, toastEye = null;
/* 모달(dialog)은 z-index 와 상관없이 늘 맨 위에 그려진다. 토스트도 popover 로 같은 층에 올려야 모달 위에 보인다.
   토스트가 떠 있는 동안 새 모달이 열리면 다시 그 위로 올린다 */
function toastUp(t) {
  if (!t.showPopover) return;   // 옛날 브라우저: 예전처럼 모달 밑에 뜬다
  t.popover = "manual";
  try { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); } catch (e) {}
}
export function toast(msg, warn) {
  const t = el("toast");
  t.textContent = msg;
  t.className = "toast" + (warn ? " warn" : "");
  t.hidden = false;
  toastUp(t);
  if (!toastEye) toastEye = new MutationObserver(l => { if (l.some(m => m.target.tagName === "DIALOG" && m.target.open)) toastUp(t); });
  toastEye.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEye.disconnect(); try { t.hidePopover(); } catch (e) {} t.hidden = true; }, warn ? 4000 : 2200);
}
export function errText(e) { return (e && (e.message || String(e))) || "잠시 후 다시 시도하세요."; }

/* "이 기기에만 저장돼요" 안내: data-local-note 가 붙은 칸마다 같은 내용을 채운다. 로그인 버튼은 [data-login] */
export const LOCAL_NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="ban-ic"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg><div class="ban-t"><b>이 기기에만 저장돼요</b><small>로그인하지 않아서 브라우저 기록을 지우면 사라질 수 있어요.</small></div><button type="button" class="go" data-login>로그인</button>';
export function mountLocalNotes(onLogin) {
  document.querySelectorAll("[data-local-note]").forEach(x => { x.innerHTML = LOCAL_NOTE; });
  document.addEventListener("click", e => { if (e.target.closest("[data-login]")) onLogin(e); });
}

/* 휴대폰 주소창 때문에 100vh 가 실제 화면보다 길다. 실제로 보이는 높이(--app-h)를 잰다.
   키보드가 올라온 동안(보이는 높이가 150px 넘게 줄면)은 값을 바꾸지 않는다 → 모달 크기는 그대로, 키보드가 위에 덮인다.
   아이폰 홈 화면 앱은 키보드가 뜨면 innerHeight 도 같이 줄어서 둘을 비교해선 모른다 → 같은 폭에서 가장 컸던 높이와 비교한다.
   (놓치면 모달은 줄어드는데 아이폰은 원래 자리의 입력칸에 맞춰 화면을 밀어 올려서, 모달이 화면 위로 사라진다)
   안드로이드에서 innerHeight 가 줄면 화면 자체가 줄어든 것이라, 모달도 같이 줄어야 한다 */
(function trackViewport() {
  const vv = window.visualViewport, root = document.documentElement;
  const ios = !!window.CSS && CSS.supports("-webkit-touch-callout", "none"), tallest = {};
  function set() {
    const h = Math.round(vv ? vv.height : window.innerHeight), w = window.innerWidth;
    if (vv && window.innerHeight - h > 150) return;
    if (ios) {
      tallest[w] = Math.max(tallest[w] || 0, h);
      if (tallest[w] - h > 150) return;
    }
    root.style.setProperty("--app-h", h + "px");
  }
  set();
  window.addEventListener("resize", set);
  if (vv) vv.addEventListener("resize", set);
})();
