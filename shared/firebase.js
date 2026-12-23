/* tenniszip 공통: Firebase 연결 하나. 캘린더·대진표·허브가 같은 프로젝트·같은 로그인을 쓴다 (운영/개발은 프로젝트가 다름) */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-app.js";
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.3.1/firebase-auth.js";

/* 개발 사이트(dev.tenniszip.com)·내 컴퓨터인지 */
export const IS_DEV = /^dev\.|^localhost$|^127\./.test(location.hostname);

/* ── Firebase 연결 정보 ─────────────────────────────────────────
   비밀번호가 아니라 "어느 프로젝트인지" 적는 주소라 공개돼도 괜찮다.
   누가 뭘 할 수 있는지는 Firestore 보안 규칙(firestore.rules)이 정한다. */
/* 운영(tenniszip.com)과 개발(dev.tenniszip.com·내 컴퓨터)은 DB·로그인 계정이 완전히 따로다.
   개발 사이트에서 저장한 일정은 운영 DB에 안 들어간다 */
const PROD = {
  apiKey: "AIzaSyAAUYmz7Xc-8BDccnr54Z3VKV3pX0qvv3E",
  projectId: "tennis-cal-96495",
  storageBucket: "tennis-cal-96495.firebasestorage.app",
  messagingSenderId: "820729296126",
  appId: "1:820729296126:web:f6d5e9b74278f8e8ffa1af",
  measurementId: "G-SS55YR817N"
};
const DEV = {
  apiKey: "AIzaSyA1EHH6tqgEGq5CkdMo0n6LJKzTchgJ3N0",
  projectId: "tenniszip-dev",
  storageBucket: "tenniszip-dev.firebasestorage.app",
  messagingSenderId: "282377372652",
  appId: "1:282377372652:web:c2b04adc78a14c6556f6c9"
};
const base = IS_DEV ? DEV : PROD;
const firebaseConfig = Object.assign({}, base, {
  // 로그인 처리 파일(/__/auth/)을 우리 주소에 직접 둔다: 아이폰 홈 화면 앱이 다른 주소의 로그인 결과를 막아서,
  // 그리고 구글 계정 선택 화면에 firebaseapp.com 대신 tenniszip.com 이 보이게. 내 컴퓨터에서 열 때만 원래 주소
  authDomain: /^(dev\.)?tenniszip\.com$/.test(location.hostname) ? location.hostname : base.projectId + ".firebaseapp.com"
});

export const app = initializeApp(firebaseConfig);
export let db;
try {
  // 브라우저에 데이터를 남겨 두어 다음에 열 때 즉시 그리고, 오프라인에서도 보인다
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch (e) {
  db = getFirestore(app);
}
export const auth = getAuth(app);
/* 구글 캘린더 연결을 유지해 주는 서버(functions/). 주소에 맞는 것이 없으면 예전 방식(1시간)으로 돈다.
   운영은 GCAL_PROD 를 true 로 바꾸면 켜진다. 그 전에 꼭: 구글 심사 끝 → 개인정보처리방침 고치기·미리 알리기 → 운영 서버 올리기 */
const GCAL_PROD = false;
export const GCAL_SERVER = location.hostname === "dev.tenniszip.com" ? {
  url: "https://asia-northeast3-tenniszip-dev.cloudfunctions.net/",
  clientId: "282377372652-2mmscqkerln6jhn2la8r7p5h3ip00lao.apps.googleusercontent.com"
} : GCAL_PROD && location.hostname === "tenniszip.com" ? {
  url: "https://asia-northeast3-tennis-cal-96495.cloudfunctions.net/",
  clientId: "820729296126-o71vc6bg42df6hfel70jsn17kjmiu8m1.apps.googleusercontent.com"
} : null;
/* 방문 통계 (Google 애널리틱스). 광고 차단기 등으로 실패해도 앱은 그대로 */
if (!IS_DEV) import("https://www.gstatic.com/firebasejs/11.3.1/firebase-analytics.js")
  .then(m => m.isSupported().then(ok => { if (ok) m.getAnalytics(app); })).catch(() => {});
