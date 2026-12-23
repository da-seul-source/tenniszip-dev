/* tenniszip 공통 로그인. 캘린더·대진표·허브가 같은 구글 계정 로그인을 쓴다 */
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-auth.js";
import { auth } from "./firebase.js?v=0f09f28d";

/* 구글 로그인 설정. scopes: 추가 권한(구글 캘린더 등). 계정은 매번 고르게 한다 */
export function googleProvider(scopes) {
  const p = new GoogleAuthProvider();
  (scopes || []).forEach(x => p.addScope(x));
  p.setCustomParameters({ prompt: "select_account" });
  return p;
}
/* 팝업으로 로그인. 팝업이 막히는 곳(아이폰 홈 화면 앱 등)이면 페이지를 넘겨서 로그인한다.
   결과: { res } 로그인됨 / { redirected: true } 구글로 넘어감(돌아오면 이어서) / { closed: true } 사용자가 창을 닫음.
   beforeRedirect: 페이지를 넘기기 직전에 할 일(돌아와서 이어 할 것 적어 두기 등). 그 밖의 실패는 throw */
export async function signInGoogle(prov, beforeRedirect) {
  try {
    return { res: await signInWithPopup(auth, prov) };
  } catch (err) {
    const code = err && err.code || "";
    if (/popup-blocked|operation-not-supported|cancelled-popup-request|web-storage-unsupported/.test(code)) {
      if (beforeRedirect) beforeRedirect();
      await signInWithRedirect(auth, prov);
      return { redirected: true };
    }
    if (/popup-closed-by-user/.test(code)) return { closed: true };
    throw err;
  }
}
