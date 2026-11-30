# 어린이 루틴 보드

글을 읽지 못하는 아이와 부모가 아이패드(가로 방향)에서 함께 쓰는 루틴 보드다. 아이가 그림 버튼을 눌러 완료를 표시하고, 누름은 서버에 기록으로 남는다. 보드 옆에는 구글 캘린더의 오늘 일정과 영등포 날씨 그림이 나오고, 기록 화면에서 주간과 월간을 돌아본다.

설계 문서는 [`docs/designs/kids-routine-board.md`](docs/designs/kids-routine-board.md)에 있다. 이 문서는 설계에서 정한 것을 어떻게 설치하고 돌리는지만 적는다.

## 구성

- Next.js 16 (App Router), TypeScript 엄격 모드, pnpm 9
- 누름은 기기(IndexedDB)에 먼저 쌓이고, 서버가 받았다고 답한 것만 지운다. 서버나 네트워크가 막혀도 버튼은 동작한다.
- 서버 함수: `/api/unlock`, `/api/events`, `/api/calendar`, `/api/weather`. `/api/unlock`을 뺀 모든 `/api/*`는 `src/proxy.ts`에서 쿠키를 확인한다.
- 기록 저장소: Supabase의 Postgres (SQL로 직접 연결, 드라이버는 `postgres`)
- 화면 파일은 서비스 워커(`@serwist/next`)가 기기에 저장해 네트워크 없이도 보드를 띄운다.
- 그림: 이 프로젝트용으로 그린 리소 인쇄풍 그림 한 벌(`scripts/draw-pictures.ts`가 생성). 글꼴: 주아체·고운돋움(OFL, 빌드 때 `next/font`로 내려받아 자체 제공). 자세한 내용은 [`public/pictures/LICENSES.md`](public/pictures/LICENSES.md).

루틴 항목, 그림, 섹션 경계 시각은 [`src/config/routine.ts`](src/config/routine.ts) 한 파일에서 고친다. 날씨 기준값은 [`src/config/weatherRules.ts`](src/config/weatherRules.ts)에 있다.

## 설치와 실행

필요한 것: Node.js 22 이상, pnpm 9. pnpm이 없으면 `npx pnpm@9 <명령>`으로 실행해도 된다.

```bash
pnpm install
cp .env.example .env.local     # 값을 채운다 (아래 환경 변수)
pnpm dev                       # http://localhost:3000
```

`pnpm dev`는 서비스 워커를 켜지 않는다. 오프라인 동작은 `pnpm build && pnpm start`로 확인한다.

환경 변수 없이도 보드는 열린다. 이 경우 `/api/*`가 401 또는 502를 돌려주므로 옆 패널은 "가져오지 못함"으로 나오고, 누름은 기기 대기 줄에 쌓인다.

| 명령 | 하는 일 |
|---|---|
| `pnpm dev` | 개발 서버 |
| `pnpm build` | 운영 빌드 (`next build --webpack`, 서비스 워커 포함) |
| `pnpm start` | 빌드 결과 실행 |
| `pnpm typecheck` | 타입 검사 |
| `pnpm lint` | ESLint (`console.log` 금지) |
| `pnpm test` | Vitest와 커버리지 (`src/lib`, `src/hooks` 줄 기준 80% 이상) |
| `pnpm test:e2e` | Playwright, WebKit, 1180×820과 820×1180. 처음 한 번 `pnpm exec playwright install webkit` |
| `pnpm db:migrate` | `db/migrations/`의 SQL을 순서대로 한 번씩 적용 |

`pnpm build`는 빌드마다 `public/sw.js`를 새로 만든다. 이 파일은 저장소에 올리지 않는다.

## 환경 변수

이름은 [`.env.example`](.env.example)에 있고 값은 비어 있다. 값은 `.env.local`(저장소에 올라가지 않음)이나 Vercel 환경 변수에 넣는다.

| 이름 | 내용 |
|---|---|
| `BOARD_PASSPHRASE` | 부모가 기기마다 한 번 입력하는 암호 문구. 8자 이상. 틀린 횟수에 제한이 없으므로 생일·이름이 아닌 무작위 값을 쓴다. |
| `SESSION_SECRET` | 쿠키 서명용 비밀 값. 32자 이상 무작위 값 (예: `openssl rand -hex 32`). |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | 서비스 계정 키 JSON 전체를 한 줄로 (예: `jq -c . key.json`). |
| `GOOGLE_CALENDAR_ID` | 읽을 캘린더의 ID. 여러 개면 쉼표로 구분한다 (예: `a@gmail.com,b@group.calendar.google.com`). |
| `DATABASE_URL` | Supabase 연결 풀 주소 (아래). |

빠진 값이 있으면 서버 로그에 어느 변수인지 이름만 남고, 응답에는 사유 코드(`server_misconfigured`, `not_configured`)만 나간다. 값은 어디에도 출력하지 않는다.

## 구글 캘린더 연결 (서비스 계정)

보드는 캘린더를 읽기만 한다. 서비스 계정에 캘린더를 읽기 전용으로 공유하는 방식이라 캘린더를 공개로 바꾸지 않는다.

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 만들고 **Google Calendar API**를 사용 설정한다.
2. **IAM 및 관리자 > 서비스 계정**에서 계정을 만든다. 역할은 줄 필요가 없다.
3. 그 계정의 **키 > 키 추가 > 새 키 만들기 > JSON**으로 키 파일을 받는다. 이 파일이 `GOOGLE_SERVICE_ACCOUNT_KEY`다. 받은 파일은 저장소 밖에 두고, 환경 변수에 넣은 뒤 지운다.
4. 계정의 이메일 주소(`...@<프로젝트>.iam.gserviceaccount.com`)를 복사한다.
5. 구글 캘린더 웹에서 어린이집 일정이 들어 있는 캘린더의 **설정 및 공유 > 특정 사용자 또는 그룹과 공유**에 그 주소를 추가하고 권한을 **일정 보기(모든 일정 세부정보)**로 한다.
6. 같은 설정 화면 아래쪽 **캘린더 통합**의 **캘린더 ID**가 `GOOGLE_CALENDAR_ID`다.
7. 캘린더를 여러 개 보려면 5~6을 캘린더마다 반복하고, ID를 쉼표로 이어 `GOOGLE_CALENDAR_ID`에 넣는다. 일정은 한 목록으로 합쳐지고, 두 캘린더에 같은 일정이 있으면 한 번만 나온다. 읽지 못한 캘린더가 있으면 읽힌 일정 아래에 "캘린더 N개를 읽지 못했어요"가 뜨고, 서버 로그에 `[calendar] calendar 2 of 3 not read: calendar_not_found`처럼 몇 번째 캘린더가 어떤 이유로 실패했는지 남는다 (주소는 남기지 않는다). 하나도 읽지 못하면 일정 칸 전체가 실패로 표시된다.

개인 계정에서 서비스 계정에 공유가 되는지는 설계 문서의 열린 질문 Q1이다. 이 절차로 일정이 읽히는지 먼저 확인한다. 로컬에서는 `pnpm dev` 뒤 로그인한 쿠키로 `/api/calendar`를 열어 본다.

### 캘린더 일정 형식의 약속

- 어린이집 전용 캘린더 하나를 읽는다.
- 일정은 **해당하는 날짜에** 넣는다. 보드는 Asia/Seoul 달력 날짜 기준으로 오늘 일정을 읽는다. 04:00 규칙은 쓰지 않는다. 00:30에 열면 그날 달력 날짜의 일정이 보인다.
- 제목은 그대로 글자로 보여준다. 해석하거나 그림으로 바꾸지 않는다.
- 종일 일정이 먼저, 시간 일정이 그다음에 시작 시각 순으로 나온다. 취소된 일정은 뺀다.

## Supabase 연결과 마이그레이션

1. Supabase에서 프로젝트를 만든다. 데이터베이스만 쓰고 로그인과 파일 저장 기능은 쓰지 않는다.
2. 대시보드의 **Connect**에서 **Transaction pooler** 연결 문자열(포트 6543)을 복사해 `DATABASE_URL`에 넣는다. 서버 함수가 요청마다 새로 뜨므로 연결 풀 주소를 쓴다.
3. 코드는 이 주소에 맞춰 준비된 문장(prepared statement)을 끄고(`prepare: false`), 연결을 1개로 제한하고, localhost가 아니면 TLS를 요구한다 (`src/lib/db/connection.ts`).
4. 표를 만든다.

   ```bash
   DATABASE_URL='<연결 문자열>' pnpm db:migrate
   ```

   `schema_migrations` 표에 적용한 파일 이름을 적어 두므로 다시 실행해도 같은 파일을 두 번 적용하지 않는다. 각 파일은 하나의 트랜잭션이라 중간에 실패하면 되돌려진다.

`001_init.sql`은 두 표(`routine_events`, `day_configs`)와 값 제약을 만들고, Supabase가 공개하는 REST API로는 두 표에 접근하지 못하게 행 수준 보안을 켠다(정책 없음). 이 앱은 직접 연결로만 읽고 쓰므로 영향이 없다. 표 구조를 바꾸는 배포는 이전 화면 코드가 새 표에서도 동작하도록 열을 추가하는 방식으로만 한다.

무료 요금제는 일주일쯤 쓰지 않으면 멈춘다. 멈추면 Supabase 대시보드에서 직접 다시 켠다. 멈춘 동안의 누름은 기기에 남았다가 다시 켠 뒤 올라간다.

## Vercel 배포

이 저장소의 작업에는 배포가 들어 있지 않다. 배포할 때는 다음을 한다.

1. Vercel에서 저장소를 연결하고, 위 환경 변수 다섯 개를 **Production**에 넣는다.
2. 빌드 명령은 `package.json`의 `build`(`next build --webpack`)를 그대로 쓴다. 서비스 워커 도구가 webpack 빌드를 쓰므로 `--webpack`을 빼면 안 된다.
3. 함수 지역은 Supabase 프로젝트와 가까운 곳으로 한다.
4. 문제가 생기면 Vercel의 이전 배포로 되돌린다.

## 아이패드 홈 화면에 추가

1. 아이패드 사파리에서 앱 주소를 연다. 처음에는 암호 문구 화면이 나온다.
2. 부모가 암호 문구를 입력한다. 맞으면 보드가 열리고 쿠키가 400일 동안 기기에 남는다. 틀리면 1초 뒤에 거절되고, 일정과 기록은 보이지 않는다.
3. 공유 버튼에서 **홈 화면에 추가**를 누른다. 주소창 없이 가로 방향 전체 화면으로 열린다.
4. 홈 화면에서 앱을 열었을 때 암호 문구를 다시 묻는다면 홈 화면 앱이 사파리와 쿠키를 따로 쓰는 것이다. 그 앱 안에서 한 번 더 입력한다. 이 동작은 기기에서 확인해야 한다(설계 문서 Q5).
5. 한 번은 인터넷이 켜진 상태로 앱을 열어 둔다. 그 뒤에는 비행기 모드에서도 보드가 뜨고 누름이 된다.
6. 새 빌드는 내려받아 두었다가 다음에 앱을 열 때 적용된다. 반영됐는지는 화면 오른쪽 아래 톱니를 2초 누르면 열리는 부모 메뉴의 **빌드 버전**으로 확인한다.

부모 메뉴에는 항목별 "오늘은 아님", 하루 전체 "쉬는 날", 암호 문구 다시 입력, 보내지 못한 누름의 수, 최근 오류, 빌드 버전이 있다.

## 비밀 값 바꾸기

- **서비스 계정 키가 샌 것으로 의심될 때.** Google Cloud Console에서 그 키를 삭제하고 새 키를 만든다. `GOOGLE_SERVICE_ACCOUNT_KEY`를 새 값으로 바꾸고 다시 배포한다. 키는 만료되지 않으므로 직접 폐기해야 한다.
- **암호 문구가 샌 것으로 의심될 때.** `BOARD_PASSPHRASE`와 `SESSION_SECRET`을 **함께** 바꾸고 다시 배포한다. 서명 값을 바꾸면 기존 쿠키가 모두 무효가 되므로 모든 기기에서 새 암호 문구를 다시 입력한다.
- **데이터베이스 비밀번호를 바꿀 때.** Supabase 대시보드에서 비밀번호를 재설정하고 `DATABASE_URL`을 새 연결 문자열로 바꾼 뒤 다시 배포한다.

비밀 값은 저장소, 테스트, 문서, 커밋 메시지 어디에도 넣지 않는다. 테스트는 실행할 때마다 가짜 값을 만들어 쓴다.

## 테스트

- 단위 테스트는 `src/**/*.test.ts`에 있다. `src/lib`(날짜·계산 규칙, 서버 함수 로직, 전송 대기 줄)와 `src/hooks`는 줄 기준 80% 이상을 요구한다.
- 저장소 SQL(`src/lib/db/eventsRepository.test.ts`)은 PGlite(WebAssembly Postgres)를 TCP 소켓으로 띄워 실제 마이그레이션 파일과 같은 `postgres` 드라이버로 시험한다. Docker나 Supabase가 필요 없다. 시험이 지키지 못하는 것은 Supabase 풀러 자체의 동작이다.
- 구글과 날씨 호출은 `fetch`를 대체해 시험한다.
- 화면 흐름(`e2e/`)은 `pnpm build` 결과를 WebKit에서 돌린다. 서버 함수 응답은 요청 가로채기로 대체하고, 암호 문구 시험만 실제 서버를 쓴다. 서버 비밀 값은 실행할 때마다 무작위로 만든다.

기기에서만 확인할 수 있는 것은 설계 문서의 "실제 기기 확인" 목록이다.

## 알려진 한계

- 누름은 부모가 옆에 있다는 전제에서만 "했다"를 뜻한다. 부모 없이 아이 혼자 누른 기록은 걸러내지 않는다.
- 18시를 넘어 귀가한 날은 손으로 외출 후 섹션으로 바꿔야 한다.
- 하루가 바뀌는 시각은 04:00이다. 00:10에 누른 "양치하기"는 전날에 들어간다.
- 기기가 오래 꺼져 있다가 보낸 누름은 서버 시계 기준 과거 62일, 미래 2일 안의 날짜만 받는다.
