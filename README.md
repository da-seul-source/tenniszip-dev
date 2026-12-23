# 🎾 테니스 캘린더 (로그인 버전)

구글 계정으로 로그인하면 사람마다 자기 캘린더가 따로 생긴다. 새 사람이 쓰려면 링크만 주면 된다.

- 처음 로그인: 이름·성별·테마 색을 고른다. 예전 캘린더 일정은 관리자가 직접 옮겨 준다.
- 오른쪽 위 톱니바퀴: 이름·성별·테마 변경, 로그아웃.
- 데이터: `users/{uid}` (프로필), `users/{uid}/events/{id}` (일정). 규칙은 `firestore.rules`.

## Firebase 설정
1. Firestore 데이터베이스 만들기 → 규칙 탭에 `firestore.rules` 내용 게시
2. Authentication → 로그인 방법 → Google 사용
3. Authentication → 설정 → 승인된 도메인에 `da-seul-source.github.io` 추가
4. 웹 앱 등록 → `index.html`의 `firebaseConfig` 교체
