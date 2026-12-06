# 어린이 루틴 보드

*   **Author:** sangji
*   **Status:** Draft
*   **Date:** 2026-11-25

--------------------------------------------------------------------------------

## Overview

글을 읽지 못하는 39개월 아이 한 명과 부모가 아이패드에서 함께 쓰는 웹앱이다. 아이가 할 일을 하나 마치면 부모가 옆에 있는 상태에서 아이가 그림 버튼을 눌러 완료를 표시한다. 누른 내용은 서버에 기록으로 남고, 부모는 주간과 월간 화면에서 루틴이 지켜졌는지 본다.

보드 옆에는 등원 전에 챙길 것을 정하는 데 쓰는 두 가지 정보가 나온다. 하나는 구글 캘린더의 오늘 일정(휴대폰의 AI 에이전트가 어린이집 공지를 읽어 올려 둔 것)이고, 다른 하나는 영등포의 날씨다.

웹앱과 서버 함수는 Vercel에 함께 올린다. 아이패드는 항상 켜 두지 않고, 부모가 필요할 때 연다.

## The Problem

지금 이 가정에는 아이가 눈으로 볼 수 있는 루틴이 없다. 밥 먹기, 세수, 옷 갈아입기 같은 일은 부모의 말로만 진행되고, 아이는 무엇을 했고 무엇이 남았는지 볼 방법이 없다. 부모도 루틴이 며칠이나 지켜졌는지 돌아볼 기록이 없다.

등원 준비에도 빈 곳이 있다. 어린이집 공지는 어린이집 앱에 있고 날씨는 다른 앱에 있어서, 아침에 준비물과 옷차림을 정하려면 여러 곳을 따로 확인해야 한다. 공지는 이미 AI 에이전트가 캘린더로 옮기고 있으므로, 같은 캘린더를 루틴 화면 옆에서 읽으면 확인할 곳이 하나로 줄어든다.

제안하는 해법은 다음 세 가지를 한 화면에 두는 것이다.

1. 아이가 누르는 그림 버튼 보드(오전, 외출 후, 오후).
2. 부모가 보는 오늘 일정과, 아이도 볼 수 있게 그림으로 바꾼 날씨.
3. 누름을 서버에 남겨 만드는 주간, 월간 기록.

이 설계가 받아들인 한계는 다음과 같다. 누름은 부모가 옆에 있다는 전제 아래에서만 "했다"를 뜻한다. 부모 없이 아이 혼자 누른 기록은 걸러내지 않는다.

## Goals

*   **G1. 글 없이 쓸 수 있는 보드.** 모든 루틴 항목은 그림 버튼이다. 아이가 버튼을 누르면 1초 안에 완료 표시가 보인다. 네트워크가 끊겨 있어도 누름과 완료 표시는 동작한다.
*   **G2. 세 섹션과 자동 첫 화면.** 오전(기상, 아침식사, 세수, 옷 갈아입기, 약 먹기, 양치, 준비물 확인), 외출 후(외투 걸기, 손 씻기), 오후(샤워, 저녁식사, 엘리하이, 약 먹기, 장난감 정리하기, 양치하기). 앱을 열면 그 시점에 맞는 섹션이 먼저 보이고, 손으로 다른 섹션으로 바꿀 수 있다.
*   **G3. 되돌리기.** 잘못 누른 완료를 되돌릴 수 있다.
*   **G4. 해당 없는 날 처리.** 부모가 항목을 "오늘은 아님"으로, 하루 전체를 "쉬는 날"로 표시할 수 있다. 이렇게 표시한 것은 완료 계산에서 빠진다.
*   **G5. 등원 준비 정보.** 지정한 캘린더의 오늘 일정과 영등포 날씨를 보드 옆에 보여준다. 날씨는 가져가거나 입을 물건의 그림으로도 보여준다. 정보를 가져오지 못했을 때는 "일정 없음"과 구분되는 실패 표시를 보여준다.
*   **G6. 남는 기록.** 누름과 되돌림은 서버 저장소에 남는다. 아이패드를 초기화하거나 바꿔도 기록은 사라지지 않는다.
*   **G7. 주간, 월간 기록 화면.** 주간 화면은 날짜마다 오전, 외출 후, 오후를 나눠 보여준다. 월간 화면은 날짜마다 잘 지킨 날, 안 지킨 날, 쉬는 날을 구분해 보여준다. 섹션의 항목을 모두 끝내면 주간 기록을 보여준다.
*   **G8. 서버 함수 보호.** 캘린더를 읽거나 기록을 읽고 쓰는 서버 함수는, 부모가 기기에서 한 번 입력한 암호 문구로 받은 쿠키가 없으면 응답하지 않는다.
*   **G9. 성공 기준.** 잘 지킨 주가 3주 이어진다. 정의는 다음과 같다.
    *   잘 지킨 날: "오늘은 아님"으로 뺀 항목을 제외하고, 그날 해당하는 항목을 모두 완료한 날.
    *   쉬는 날: 지킨 날로도 안 지킨 날로도 세지 않는다.
    *   앱을 열지 않은 날: 안 지킨 날.
    *   잘 지킨 주: 7일 중 잘 지킨 날이 6일 이상인 주. 쉬는 날이 3일 이상인 주는 세지 않고 건너뛴다.
*   **G10. 말로 남기는 독서 기록.** 그날 읽은 책의 제목과 한 줄 이야기를 말로 남긴다. 하루에 여러 권을 남길 수 있고, 잘못 남긴 것은 지울 수 있다. 네트워크가 끊겨 있어도 남길 수 있고, 남긴 것은 서버 저장소에 쌓인다. 독서 기록은 루틴 완료 계산(G9)에 들어가지 않는다.

## Non-Goals

*   **앱 안 루틴 편집기.** 항목은 설정 파일에서 고친다.
*   **여러 아이, 여러 사용자, 로그인, 권한.** 사용자는 한 가정이고 보호 수단은 암호 문구 하나다.
*   **가정 내 LifeOS 기능.** 가족 각자의 일정 화면과 루틴 관리 화면은 이후 확장 대상이다. 첫 버전이 이를 위해 하는 일은 기록을 서버 저장소에 두는 것 하나다.
*   **부모 없이 아이 혼자 쓰는 방식.** 화면 잠금, 거치형 상시 표시, 앱 이탈 방지는 만들지 않는다.
*   **누름이 실제 수행인지 검증하는 기능.** 부모가 옆에 있는 것이 확인이다.
*   **투약 기록.** "약 먹기"의 누름은 약을 먹였다는 기록으로 쓰지 않는다.
*   **알림, 점수, 게임 요소, 휴대폰용 화면.**
*   **캘린더에 쓰기.** 보드는 캘린더를 읽기만 한다. 공지를 캘린더에 올리는 일은 휴대폰 에이전트가 한다.

## Open Questions

작성자가 정한 항목(캘린더 접근, 기록 저장소와 그 업체, 섹션 선택 규칙, 앱 틀, 되돌리기 동작, 그림 출처)은 기술 계획에 반영하고 여기서 뺐다. 아래는 남은 항목이다.

*   **Q1. 서비스 계정 공유가 이 계정에서 되는지.** 개인 구글 캘린더를 서비스 계정 메일 주소에 읽기 전용으로 공유할 수 있는지 실제 계정으로 확인해야 한다.
*   **Q2. 캘린더 일정의 형식.** 기술 계획은 "어린이집 전용 캘린더 하나, 일정은 해당하는 날에 넣는다"로 가정했다. 휴대폰 에이전트가 실제로 그렇게 올리는지 확인해야 한다.
*   **Q3. 날씨 출처와 기준값.** 기술 계획은 Open-Meteo와 임시 기준값을 가정했다. 서비스의 이용 조건, 응답 항목 이름, 한국 미세먼지 값의 정확도는 확인하지 않았다. 기준값은 써 보면서 고친다.
*   **Q5. 실제 기기 확인.** 아이패드 에어의 세대와 iPadOS 버전. 홈 화면에 추가한 앱이 사파리와 쿠키를 따로 쓰는지. 다시 열었을 때 페이지가 새로 읽히지 않고 이어지는지.
*   **Q7. Next.js에서 오프라인 동작을 붙이는 방법.** 서비스 워커 도구의 선택과, 프레임워크 자체 캐시와 엇갈리지 않게 하는 설정은 시험이 필요하다.
*   **Q8. 홈 화면 앱에서 음성 인식이 되는지.** 사파리 탭에서는 브라우저 음성 인식이 동작하지만, 홈 화면에 추가한 앱에서는 막혀 있다는 보고가 여러 해 있었고 최근 상태는 자료가 엇갈린다. 아이패드에서 직접 확인해야 한다. 막혀 있으면 칸을 눌러 키보드의 받아쓰기로 말한다.

## Critical User Journeys (CUJs)

### CUJ 1: 아침 루틴을 누른다

*   **Given**: 평일 07:30. 부모가 암호 문구를 이미 입력해 둔 아이패드에서 앱을 연다. 오늘 누른 항목은 없다.
*   **When**: 아이가 세수를 마치고 세수 그림 버튼을 누른다.
*   **Then**: 오전 섹션이 먼저 보인다. 세수 버튼에 1초 안에 완료 표시가 붙는다. 이 누름은 서버에 오늘 날짜, 오전 섹션, 세수 항목으로 남는다. 나머지 버튼은 그대로다.

### CUJ 2: 잘못 누른 것을 되돌린다

*   **Given**: 아이가 아직 하지 않은 양치 버튼을 눌러 완료 표시가 붙어 있다.
*   **When**: 부모가 되돌리기 동작을 한다.
*   **Then**: 양치 버튼의 완료 표시가 사라진다. 되돌림도 서버에 남고, 그날의 완료 계산에서 양치는 미완료가 된다.

### CUJ 3: 등원 전에 챙길 것을 본다

*   **Given**: 캘린더에 오늘 날짜로 "체육복 입고 등원" 일정이 있다. 오늘 영등포에 비 예보가 있다.
*   **When**: 부모가 아침에 앱을 연다.
*   **Then**: 옆 패널에 "체육복 입고 등원" 일정이 보인다. 날씨 영역에 우산 그림이 보인다. 두 정보에는 가져온 시각이 함께 표시된다.

### CUJ 4: 정보를 가져오지 못했다

*   **Given**: 서버 함수가 캘린더를 읽지 못하는 상태다.
*   **When**: 부모가 앱을 연다.
*   **Then**: 보드의 버튼은 평소처럼 동작한다. 옆 패널에는 "일정 없음"이 아니라 가져오지 못했다는 표시가 보인다.

### CUJ 5: 약을 먹지 않는 날

*   **Given**: 오늘은 처방받은 약이 없다.
*   **When**: 부모가 오전의 "약 먹기"를 "오늘은 아님"으로 표시하고, 아이가 나머지 오전 항목 6개를 모두 누른다.
*   **Then**: 오전 섹션은 모두 끝난 것으로 처리되고 주간 기록이 보인다. 기록에서 오늘 오전은 완료로 남는다.

### CUJ 6: 한 달을 돌아본다

*   **Given**: 3주치 기록이 서버에 있다. 그중 하루는 쉬는 날로 표시되어 있다.
*   **When**: 부모가 기록 섹션에서 월간 화면을 연다.
*   **Then**: 날짜마다 잘 지킨 날, 안 지킨 날, 쉬는 날이 서로 다른 표시로 보인다. 쉬는 날은 어느 쪽으로도 세지 않는다. 다른 기기에서 같은 암호 문구로 열어도 같은 기록이 보인다.

### CUJ 7: 처음 기기를 설정한다

*   **Given**: 암호 문구를 입력한 적 없는 기기다.
*   **When**: 부모가 앱 주소를 열고 암호 문구를 입력한다.
*   **Then**: 맞는 문구면 보드가 열리고, 이후에는 다시 묻지 않는다. 틀린 문구면 일정과 기록은 보이지 않는다.

### CUJ 8: 읽은 책을 말로 남긴다

*   **Given**: 저녁에 그림책 한 권을 읽었다. 독서 탭을 연다.
*   **When**: 부모나 아이가 제목 칸의 마이크 버튼을 누르고 책 제목을 말한다. 이어서 한 줄 칸의 마이크 버튼을 누르고 어떤 이야기였는지 한 줄로 말한 뒤 "남기기"를 누른다.
*   **Then**: 말한 내용이 칸에 글자로 나타난다. 남긴 기록은 곧바로 오늘 날짜 아래에 보이고, 서버에 오늘 날짜, 제목, 한 줄로 남는다. 앱을 다시 열어도, 다른 기기에서 열어도 보인다. 잘못 알아들은 칸은 마이크를 다시 눌러 다시 말한다.

## Technical Plan (Architecture)

### 작성자가 정한 구조

| 결정 | 선택 | 받아들인 한계 |
|---|---|---|
| 앱 틀 | Next.js. 화면과 서버 함수를 한 프로젝트에 두고 Vercel에 올린다. | 오프라인 동작에 추가 설정이 필요하다(Q7). |
| 캘린더 접근 | 구글 서비스 계정. 캘린더를 서비스 계정에 읽기 전용으로 공유한다. | 계정 키는 만료되지 않는다. 새면 직접 폐기한다. |
| 기록 저장소 | Supabase의 Postgres. 데이터베이스로만 쓰고 Supabase의 로그인과 파일 저장 기능은 이번 범위에서 쓰지 않는다. | 무료 요금제는 일주일쯤 쓰지 않으면 멈추고, Supabase 대시보드에서 직접 다시 켜야 한다. 멈춘 동안의 누름은 기기의 전송 대기 줄에 남았다가 다시 켠 뒤 올라간다. 멈춤 기준과 용량은 가입할 때 확인한다 [확인 필요]. |
| 그림 출처 | Fluent Emoji(Microsoft, MIT 라이선스). 딱 맞는 그림이 없는 세 항목은 비슷한 사물로 대신한다: 세수는 비누, 외투 걸기는 옷걸이, 엘리하이는 태블릿. | 사물 그림이라 행동을 직접 보여주지 못한다. 아이가 못 알아보는 항목만 ARASAAC 픽토그램(CC BY-NC-SA, 출처 표시 필수, 비상업 한정)으로 바꾼다. 두 라이선스는 받을 때 각 저장소의 라이선스 파일로 확인한다 [확인 필요]. |
| 첫 화면 섹션 | 시계만. 11시 전 오전, 11시~18시 외출 후, 18시 이후 오후. | 18시 넘어 귀가한 날은 손으로 외출 후 섹션으로 바꿔야 한다. |
| 되돌리기 | 완료된 버튼을 다시 누르면 미완료가 된다. | 아이가 반복해 누르면 켜졌다 꺼졌다 한다. 마지막 상태가 기록에 남는다. |
| 서버 함수 보호 | 암호 문구 하나와 쿠키 | 문구를 아는 사람은 누구나 읽고 쓸 수 있다. |

### 구성 요소와 데이터 흐름

```mermaid
flowchart LR
  subgraph iPad[아이패드 브라우저]
    UI[보드 화면\n섹션, 그림 버튼]
    Panel[옆 패널\n일정, 날씨 그림]
    Hist[기록 화면\n주간, 월간]
    Q[(기기 저장소\n오늘 상태, 전송 대기 줄)]
  end
  subgraph Vercel[Vercel]
    MW[쿠키 확인]
    Unlock[/api/unlock/]
    Ev[/api/events/]
    Cal[/api/calendar/]
    Wx[/api/weather/]
  end
  DB[(Postgres)]
  GCal[구글 캘린더 API]
  OM[날씨 예보 서비스]
  Agent[휴대폰 AI 에이전트] -->|공지를 일정으로 등록| GCal
  UI --> Q
  Q -->|누름 묶음 전송| MW
  Panel --> MW
  Hist --> MW
  MW --> Ev --> DB
  MW --> Cal -->|서비스 계정 키| GCal
  MW --> Wx --> OM
  UI -.첫 설정.-> Unlock
```

흐름을 말로 풀면 다음과 같다.

1.  **누름.** 아이가 버튼을 누르면 화면이 먼저 바뀐다. 누름은 기기 저장소의 전송 대기 줄에 들어가고, 네트워크가 되면 `/api/events`로 묶어서 보낸다. 서버가 받았다고 답한 누름만 대기 줄에서 지운다. 보드는 서버 응답을 기다리지 않으므로 Postgres가 멈춰 있거나 와이파이가 끊겨도 버튼은 동작한다.
2.  **옆 패널.** 화면이 보일 때마다 `/api/calendar`와 `/api/weather`를 부른다. 두 호출은 보드와 따로 돌고, 실패해도 보드에 영향을 주지 않는다.
3.  **기록 화면.** `/api/events`에서 날짜 범위의 누름을 받아, 화면 쪽에서 날짜별 상태를 계산한다. 같은 계산 코드를 보드의 "섹션 완료" 판정에도 쓴다.
4.  **보호.** `/api/unlock`을 뺀 모든 서버 함수는 요청 앞단에서 쿠키를 확인한다. 화면 파일 자체는 공개다.

### 화면 구성

*   **방향과 배치.** 가로 방향 기준이다. 왼쪽 약 70%가 보드, 오른쪽 약 30%가 옆 패널이다. 스크롤 없이 한 화면에 들어간다. 오전의 버튼 7개는 4개와 3개 두 줄로 놓는다.
*   **섹션 전환.** 위쪽에 그림 탭 네 개를 둔다: 오전(해), 외출 후(현관문), 오후(달), 기록(달력). 글자는 부모용으로 작게 붙인다.
*   **버튼.** 그림 하나와 작은 글자 하나다. 누르면 그림 위에 큰 도장 그림이 얹히고 그림은 약간 흐려진다. 누른 뒤 1.5초 동안은 같은 버튼의 추가 접촉을 무시한다. 그 뒤에 완료된 버튼을 다시 누르면 미완료가 된다.
*   **섹션 완료.** 섹션의 해당 항목이 모두 완료되면 보드 위에 이번 주 기록이 겹쳐 나온다. 날짜 7개에 오전, 외출 후, 오후 세 줄이다. 아무 곳이나 누르면 닫히고 보드로 돌아온다. 보드를 대체하지 않으므로 방금 누른 항목도 닫은 뒤 되돌릴 수 있다.
*   **부모 조작.** 화면 구석의 작은 톱니 그림을 2초 누르면 부모 메뉴가 열린다. 여기서 항목별 "오늘은 아님", 하루 전체 "쉬는 날", 암호 문구 다시 입력, 최근 오류와 빌드 버전을 본다.
*   **옆 패널.** 위쪽은 날씨 그림(우산, 외투, 마스크 등 가져가거나 입을 물건), 아래쪽은 오늘 일정의 제목 목록이다. 날씨 그림은 버튼과 다른 모양(테두리 없음, 작은 크기)으로 그려 누르는 것으로 보이지 않게 한다. 각 영역에 가져온 시각을 표시한다. 상태는 네 가지다: 불러오는 중, 내용 있음, 일정 없음, 가져오지 못함.
*   **기록 화면.** 주간과 월간을 전환한다. 주간은 섹션 완료 때 겹쳐 나오는 것과 같은 부품이다. 월간은 날짜마다 잘 지킨 날, 안 지킨 날, 쉬는 날, 기록 없는 미래를 서로 다른 그림으로 보여주고, 이어진 잘 지킨 주의 수를 함께 보여준다.
*   **독서 화면.** 탭은 오후와 기록 사이에 둔다(펼친 책). 위쪽 카드에 책 제목과 한 줄 이야기 두 칸이 있고, 칸마다 큰 마이크 버튼이 있다. 버튼을 누르고 말하면 듣는 동안 알아들은 글자가 칸에 나타난다. 두 칸이 차면 "남기기"가 켜진다. 아래에는 오늘 남긴 것부터 최근 8주의 기록이 날짜별로 나온다. 기록마다 작은 "지우기"가 있다. 음성 인식을 쓸 수 없는 기기에서는 마이크 버튼을 숨기고, 칸을 눌러 키보드의 받아쓰기로 말하라고 안내한다.

### 날짜와 섹션 규칙

*   **시간대.** 모든 날짜 계산은 `Asia/Seoul`로 고정한다. 기기의 시간대 설정과 UTC 날짜는 쓰지 않는다.
*   **하루가 바뀌는 시각.** 새벽 04:00이다. 00:10에 누른 "양치하기"는 전날에 들어간다. (초안이 둔 가정이다.)
*   **첫 화면.** 04:00~11:00 오전, 11:00~18:00 외출 후, 18:00~다음 날 04:00 오후. 경계 시각은 설정 파일에 둔다.
*   **다시 보일 때.** 화면이 다시 보일 때마다 날짜와 첫 화면 섹션을 다시 계산한다. 날짜가 바뀌었으면 보드를 새 날짜의 빈 상태로 바꾼다. 날짜가 같으면 부모가 손으로 바꾼 섹션을 유지한다.
*   **시간 밖의 누름.** 어느 시각에 누르든 그 섹션의 누름으로 센다. 시계는 첫 화면만 정한다.
*   **한 주.** 월요일에 시작해 일요일에 끝난다.

### 데이터 모델

누름은 고치지 않고 덧붙이기만 한다. 그날의 상태는 누름을 시간순으로 읽어 계산한다.

```text
표 routine_events
  id            uuid, 기본 키. 기기가 만든다. 같은 누름을 두 번 보내도 한 줄만 남는다.
  day           date. Asia/Seoul, 04:00 기준으로 계산한 날짜
  section       text. morning | outing | evening. kind가 rest, unrest이면 비어 있다.
  item_id       text. 섹션 안에서 고정된 식별자(예: morning.medicine). rest, unrest이면 비어 있다.
  kind          text. done | undo | skip | unskip | rest | unrest
  occurred_at   timestamptz. 기기에서 누른 시각
  received_at   timestamptz. 서버가 받은 시각

표 day_configs
  day           date, 기본 키
  items         jsonb. 그날 보드에 있던 항목 식별자 목록(섹션별)
```

*   `skip`은 "오늘은 아님", `rest`는 "쉬는 날"이다. `unskip`과 `unrest`는 그 표시를 푼다.
*   `day_configs`는 누름과 함께 온 그날의 항목 목록으로 저장하고, 같은 날 다시 오면 나중 것으로 바꾼다. 나중에 설정 파일에서 항목을 고쳐도 지난 날의 분모는 바뀌지 않는다. 오늘은 저장된 목록이 아니라 보드에 지금 있는 항목으로 판정한다.
*   약 먹기는 오전과 오후에 각각 있으므로 식별자를 `morning.medicine`, `evening.medicine`처럼 섹션을 붙여 구분한다.

계산 규칙은 다음과 같다.

```text
항목 상태    = 그 (day, item_id)의 마지막 done/undo 누름. 없으면 미완료.
               마지막 skip/unskip 누름이 skip이면 "해당 없음".
섹션 완료    = 해당 없음이 아닌 항목이 하나 이상 있고, 그 항목이 모두 완료.
섹션 해당 없음 = 모든 항목이 해당 없음.
쉬는 날      = 그 day의 마지막 rest/unrest 누름이 rest.
잘 지킨 날   = 쉬는 날이 아니고, 완료된 섹션이 하나 이상 있고,
               나머지 섹션은 모두 완료이거나 해당 없음.
안 지킨 날   = 쉬는 날도 잘 지킨 날도 아닌 지난 날. 누름이 없는 날을 포함한다.
잘 지킨 주   = 쉬는 날이 2일 이하이고 잘 지킨 날이 6일 이상인 주.
건너뛰는 주  = 쉬는 날이 3일 이상인 주. 이어짐을 끊지도 늘리지도 않는다.
성공         = 잘 지킨 주가 건너뛰는 주를 빼고 3번 이어짐.
```

### 독서 기록의 데이터

누름과 같은 방식이다. 고치지 않고 덧붙이기만 하고, 화면은 줄들을 읽어 계산한다.

```text
표 reading_entries
  id            uuid, 기본 키. 기기가 만든다. 같은 줄을 두 번 보내도 한 줄만 남는다.
  day           date. 누름과 같은 04:00 기준 날짜. 지우기 줄은 지우는 기록의 날짜를 갖는다.
  kind          text. note | remove
  note_id       uuid. remove일 때 지우는 기록의 id. note이면 비어 있다.
  title         text. 책 제목, 1~80자. remove이면 비어 있다.
  line          text. 한 줄 이야기, 1~200자. remove이면 비어 있다.
  occurred_at   timestamptz. 기기에서 남긴 시각
  received_at   timestamptz. 서버가 받은 시각
```

```text
그날의 독서 기록 = 그 day의 note 줄 가운데, 자기 id를 가리키는 remove 줄이 없는 것. 남긴 시각 순.
```

*   고치는 기능은 따로 없다. 지우고 다시 남긴다.
*   음성은 기기의 브라우저가 글자로 바꾼다(Web Speech API, 한국어). 서버에는 글자만 온다. 소리는 이 앱의 서버에 보내지 않고 저장하지도 않는다. 사파리의 음성 인식은 애플의 받아쓰기를 쓴다.
*   마이크는 버튼을 누를 때마다 한 번 듣는다. 한 칸을 듣고 나서 다음 칸으로 저절로 넘어가지 않는다. 사파리는 사용자의 누름 안에서만 듣기를 시작할 수 있기 때문이다.
*   기기에서 남긴 기록은 기기 저장소에 62일 동안 두어, 서버가 받기 전에도 다시 열었을 때 보인다.

### 일기의 데이터

독서 기록과 같은 방식으로 덧붙이기만 한다. 줄은 하나의 종류뿐이다.

```text
표 diary_entries
  id            uuid, 기본 키. 기기가 만든다. 같은 줄을 두 번 보내도 한 줄만 남는다.
  day           date. 누름과 같은 04:00 기준 날짜.
  text          text. 0~500자(코드 포인트). 빈 글은 그날의 일기를 지운 것이다.
  occurred_at   timestamptz. 기기에서 남긴 시각
  received_at   timestamptz. 서버가 받은 시각
```

```text
그날의 일기 = 그 day의 줄 가운데 occurred_at이 가장 늦은 것. 같으면 id가 큰 것. 그 글이 비면 일기 없음.
```

*   하루에 일기 하나를 고쳐 쓴다. 고친 글은 새 줄로 덧붙고, 가장 나중 줄이 이긴다.
*   오늘과 지난 날(서버 시계 기준 62일 안)만 쓸 수 있다. 앞으로 올 날은 쓸 수 없다.
*   음성과 마이크는 독서 기록과 같다. 말한 글은 칸의 글 뒤에 한 칸 띄어 이어 붙고, 500자를 넘기면 말한 글은 넣지 않고 안내한다.
*   기기 저장소(`diary:v1`)와 전송 대기 줄(`diary-queue:v1`)은 독서 기록과 같은 틀을 쓴다.

### 일기의 목소리와 영상

글 일기와 별개로, 날짜에 아이의 목소리나 영상을 남긴다. 파일은 부모 개인의 구글 드라이브(OAuth refresh token, 범위 `drive.file`)에 두고, 서버는 어느 파일인지만 안다. 글 일기가 "기기에 먼저 쌓고 서버가 받았다고 하면 지우는" 덧붙이기 기록인 것과 달리, 파일은 오프라인 대기 줄에 넣을 수 없으므로 **서버가 원본을 쥔다.**

```text
표 diary_media
  id             uuid, 기본 키. 기기가 만든다. 같은 id로 다시 시작하면 같은 행의 새 업로드 세션을 받는다.
  day            date
  kind           'audio' | 'video'
  mime_type      text. 코덱 표기를 뺀 값. 종류별 허용 목록 안의 것만 받는다.
  bytes          bigint. 0보다 크고 종류별 한도(목소리 30MB, 영상 500MB) 이하.
  drive_file_id  text. 서버가 드라이브에서 받아 둔 파일 id. 기기에는 내보내지 않는다.
  status         'pending' | 'ready'
  occurred_at    timestamptz. 서버가 시작을 받은 시각
  received_at    timestamptz
  removed_at     timestamptz, 비어 있으면 지워지지 않음
```

*   **올리는 순서.** (1) `POST /api/diary/media`가 `files.generateIds`로 파일 id를 받고, 드라이브의 이어 올리기(resumable) 세션을 앱 폴더 안에 열어 행을 `pending`으로 저장하고 `uploadUrl`을 준다. 세션을 열 때 요청의 `Origin`을 함께 보내 브라우저가 그 주소로 직접 PUT할 수 있게 한다. (2) 브라우저가 `uploadUrl`로 바이트를 직접 PUT한다. 바이트는 우리 서버를 지나지 않는다(Vercel 함수 본문 4.5MB 한도). (3) `POST /api/diary/media/[id]/complete`가 드라이브에 파일이 있고 휴지통에 있지 않고 크기가 0보다 큰지 묻고, 맞으면 `ready`로 바꾼다. 기기는 드라이브 파일 id를 어디에도 보내지 않는다.
*   `ready`이고 지워지지 않은 행만 목록에 나오고 재생된다.
*   **재생.** `GET /api/diary/media/[id]`는 드라이브에서 파일을 스트림으로 받아 그대로 넘긴다. `Range` 요청 머리글을 전달하고 상태(200/206)와 `Content-Length`, `Content-Range`, `Accept-Ranges`를 그대로 돌려준다. 아이패드 사파리는 Range가 없으면 영상을 재생하지 않는다.
*   **지우기.** 드라이브 파일을 휴지통으로 옮기고(`trashed: true`, 30일 안에 되살릴 수 있다. 영구 삭제는 하지 않는다) 행에 `removed_at`을 적는다. 다시 불러도 결과가 같다.
*   **드라이브가 연결되지 않은 경우.** 네 환경 변수가 모두 비어 있으면 `GET /api/diary/media`는 `{ configured: false }`를 답하고 화면은 목소리·영상 조작부를 그리지 않는다. 다른 경로는 503(`drive_not_configured`).
*   **기기의 흐름.** 올리기 흐름은 하나의 상태 기계다: 쉼 → 마이크 기다림(눌렀을 때 바로 들어가므로 두 번 눌러도 녹음은 하나) → 녹음(흐른 시간) → 올리기(시작, 보내기, 확인) → 쉼, 실패하면 파일을 메모리에 쥔 채 실패(이유)가 되고 다시 올리기는 같은 id로 처음 또는 확인 단계부터 이어 간다. 이 흐름은 달력이 아니라 보드(`BoardApp`)가 쥐고 있어서, 달력을 떠났다 돌아와도 올리던 것과 실패한 파일, 다시 올리기가 그대로 있다. 다시 올릴 때 드라이브에 파일이 이미 있으면 서버가 `uploaded`라고 답하고 기기는 바로 확인 단계로 간다. 영상은 앱에서 녹화하지 않고 파일 선택창으로 받는다. `capture` 속성은 달지 않는다. 달면 아이패드OS가 카메라만 열고 사진 보관함의 영상은 고를 수 없다. 목소리는 `MediaRecorder`로 녹음하며 5분에서 저절로 멈춘다.
*   **CSP.** `connect-src`에 `https://www.googleapis.com`(업로드 세션 주소)을, `media-src`에 `'self' blob:`을 더한다. 다른 지시문은 바꾸지 않는다.
*   **쿠키 확인.** 새 경로는 모두 `/api/*`이므로 `src/proxy.ts`가 쿠키를 확인한다.
*   **환경 변수.** `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID`. 한 묶음으로 선택 사항이다. 값은 `pnpm drive:setup`(데스크톱 앱 유형 OAuth 클라이언트의 루프백 흐름)이 터미널에 출력한다.
*   **실제 드라이브로 확인하지 못한 것.** `files.generateIds`가 `drive.file` 범위에서 받아들여지는지, 세션 주소로의 교차 출처 PUT과 사전 요청(preflight)이 열리는지, Vercel을 지나는 Range 스트리밍이 사파리 영상 재생에 충분한지는 실제 계정에서 확인해야 한다.

### 서버 함수

| 경로 | 하는 일 | 실패할 때 |
|---|---|---|
| `POST /api/unlock` | 받은 문구를 환경 변수의 암호 문구와 비교한다. 맞으면 서명한 값을 담은 쿠키를 심는다. 쿠키는 스크립트가 읽을 수 없고 HTTPS에서만 전송되며 400일 유지된다. | 틀리면 401. 1초 늦게 답한다. |
| `POST /api/events` | 누름 묶음을 받아 `routine_events`에 넣는다. 같은 `id`는 무시한다. 함께 받은 항목 목록을 그날의 `day_configs`로 저장하고, 이미 있으면 바꾼다. | 형식이 틀린 누름이 있으면 400과 함께 어느 누름인지 알려준다. 저장 실패는 500. 기기는 대기 줄을 유지하고 다시 보낸다. |
| `GET /api/events?from=&to=` | 날짜 범위의 누름과 `day_configs`를 돌려준다. 범위는 최대 62일이다. | 범위가 틀리면 400. |
| `GET /api/calendar` | 서비스 계정으로 지정한 캘린더의 오늘(Asia/Seoul 달력 날짜) 일정을 읽어 제목, 종일 여부, 시작 시각, 가져온 시각을 돌려준다. | 구글 호출이 실패하면 502와 사유 코드. 화면은 "가져오지 못함"을 보여준다. |
| `GET /api/weather` | 영등포 좌표의 오늘 08:00~19:00 예보를 읽어 최대 강수 확률, 체감 온도 범위, 미세먼지 값과 이를 바꾼 그림 목록을 돌려준다. 서버에서 30분 동안 같은 결과를 재사용한다. | 호출이 실패하면 502. 화면은 "모름" 그림을 보여준다. |
| `POST /api/reading` | 독서 기록 줄 묶음(`note`, `remove`)을 받아 `reading_entries`에 넣는다. 같은 `id`는 무시한다. | 형식이 틀린 줄이 있으면 400과 함께 어느 줄인지 알려준다. 저장 실패는 500. 기기는 대기 줄을 유지하고 다시 보낸다. |
| `GET /api/reading?from=&to=` | 날짜 범위(최대 62일)의 독서 기록 줄을 돌려준다. | 범위가 틀리면 400. |
| `POST /api/diary` | 일기 줄 묶음을 받아 `diary_entries`에 넣는다. 같은 `id`는 무시한다. | 형식이 틀린 줄이 있으면 400과 함께 어느 줄인지 알려준다. 저장 실패는 500(`save_failed`). 기기는 대기 줄을 유지하고 다시 보낸다. |
| `GET /api/diary?from=&to=` | 날짜 범위(최대 62일)의 일기 줄을 돌려준다. | 범위가 틀리면 400(`invalid_range`), 읽기 실패는 500(`read_failed`). |
| `GET /api/diary/media?from=&to=` | 날짜 범위의 목소리·영상(`ready`, 지워지지 않은 것)을 `{ configured, media }`로 돌려준다. | 범위가 틀리면 400, 읽기 실패는 500(`read_failed`). |
| `POST /api/diary/media` | `{ id, day, kind, mimeType, bytes }`를 검사하고 드라이브 업로드 세션을 열어 `{ uploadUrl }`을 준다. 같은 id로 `pending` 행이 다시 오면 같은 행의 새 세션을 준다. | 형식이 틀리면 400(`invalid_media`), 올 수 없는 날은 400(`day_not_allowed`), 이미 쓰인 id는 409(`id_taken`), 드라이브 실패는 502(`drive_*`), 연결 안 됨은 503. |
| `POST /api/diary/media/[id]/complete` | 드라이브에서 파일이 온전한지 확인하고 `ready`로 바꿔 미디어를 돌려준다. 다시 불러도 같다. | 아직 다 안 올라갔으면 409(`upload_incomplete`), 없는 행은 404. |
| `GET /api/diary/media/[id]` | 파일을 스트림으로 재생한다(Range 전달, 200/206). | 없거나 `ready`가 아니면 404, 드라이브 실패는 502. |
| `DELETE /api/diary/media/[id]` | 드라이브 파일을 휴지통으로 옮기고 행을 지운 것으로 표시한다. 다시 불러도 같다. | 드라이브 실패는 502(행은 그대로). |

*   **일정의 날짜.** 캘린더 일정은 달력 날짜 기준이므로 04:00 규칙을 쓰지 않는다. 00:30에 열면 그날 달력 날짜의 일정이 보인다.
*   **일정 형식의 약속.** 보드는 지정한 캘린더의 일정 제목을 그대로 보여준다. 제목을 해석하거나 그림으로 바꾸지 않는다. 휴대폰 에이전트는 공지가 해당하는 날에 일정을 넣는다(Q2).
*   **날씨 그림 규칙(임시값, 설정 파일).** 최대 강수 확률 40% 이상이면 우산. 최저 체감 온도 5도 미만이면 두꺼운 외투, 5도 이상 15도 미만이면 얇은 겉옷. 초미세먼지가 "나쁨" 이상이면 마스크. 값은 쓰면서 고친다(Q3).

### 설정과 비밀 값

*   **루틴 설정 파일.** 섹션, 항목 식별자, 표시 이름, 그림 파일, 경계 시각, 날씨 기준값을 한 파일에 둔다. 저장소에 올린다.
*   **Vercel 환경 변수.** 암호 문구, 쿠키 서명용 비밀 값, 서비스 계정 키, 캘린더 식별자, Postgres 연결 문자열. 저장소와 화면 묶음에는 들어가지 않는다.
*   **기기 저장소.** 오늘의 상태, 이 기기에서 남긴 최근 독서 기록과 일기, 전송 대기 줄(누름용, 독서 기록용, 일기용)만 둔다. 기록의 원본은 Postgres다. 기기 저장소가 지워지면 보내지 못한 누름만 잃는다.

### 오프라인과 업데이트

*   화면 파일은 서비스 워커가 기기에 저장해 두고, 네트워크가 없어도 보드를 띄운다.
*   새 빌드가 있으면 내려받아 두었다가 다음에 앱을 열 때 적용한다. 부모 메뉴에 빌드 버전을 보여줘 반영 여부를 확인할 수 있게 한다.
*   옆 패널과 기록 화면은 네트워크가 필요하다. 없으면 "가져오지 못함"을 보여준다.
*   독서 기록은 네트워크 없이도 칸에 직접 써서 남길 수 있다. 마이크 버튼의 음성 인식은 네트워크가 필요할 수 있다.

### 초안이 정한 가정

작성자에게 묻지 않고 초안이 정한 항목이다. 이 절을 검토할 때 바꿀 수 있다.

*   하루가 바뀌는 시각은 04:00.
*   완료 모양은 도장을 얹고 그림을 약간 흐리게 한다.
*   섹션 완료 때 주간 기록은 보드 위에 겹쳐 보여주고 누르면 닫힌다.
*   부모 조작은 톱니 그림을 2초 눌러 여는 메뉴에 둔다.
*   캘린더 일정 제목은 그림으로 바꾸지 않고 글자로 보여준다.
*   날씨는 08:00~19:00 예보를 쓰고 미세먼지를 포함한다.
*   한 주는 월요일에 시작한다.

## Alternatives Considered

브레인스토밍에서 버린 대안(A~K, N, O, U)과 이 초안을 쓰면서 버린 대안(L, M, P~T), 초안을 저장한 뒤 업체와 그림 출처를 정하면서 버린 대안(V~X)이다.

### 제품 범위

#### Alternative A: 종이나 자석 판으로 1~2주 먼저 시험

*   **Pros**: 만들지 않고도 아이가 관심을 보이는지, 그림을 이해하는지, 오전 7개가 많은지 확인할 수 있다.
*   **Cons**: 기록이 남지 않는다. 캘린더와 날씨를 붙일 수 없다.
*   **Reason for Rejection**: Rejected by author: 이 앱을 가정 내 LifeOS로 넓혀 갈 시작점으로 삼는다.

#### Alternative B: 기존 그림 루틴 앱 사용

*   **Pros**: 만들 것이 없다. 그림과 완료 표시가 이미 있다.
*   **Cons**: 에이전트가 올린 캘린더 일정을 옆에 보여주지 못한다. 기록이 그 앱 안에 갇힌다.
*   **Reason for Rejection**: Rejected by author: 가정 내 LifeOS로 넓혀 갈 자체 앱이 필요하다.

#### Alternative C: 보드만 있는 첫 버전

*   **Pros**: 정적 페이지 하나로 끝난다. 서버, 계정, 비밀 값이 필요 없다.
*   **Cons**: 등원 준비 정보와 기록 화면이 없다.
*   **Reason for Rejection**: Rejected by author: 첫 버전에 캘린더 패널과 월간 기록을 넣는다.

#### Alternative D: 누름을 의식으로 보고 기록은 장식으로 둔다

*   **Pros**: 누름이 실제 수행인지 따질 필요가 없다. 기록이 사라져도 문제가 없다.
*   **Cons**: 부모가 루틴이 지켜졌는지 돌아볼 수 없다.
*   **Reason for Rejection**: Rejected by author: 보드는 기록이며 부모가 아이와 함께 누른다.

#### Alternative E: 거치형 상시 표시 또는 벽 그림과 아이패드 분리

*   **Pros**: 루틴이 항상 눈에 보인다. 아이가 부모 없이 시작할 수 있다.
*   **Cons**: 거치대, 상시 전원, 앱 이탈 방지 설정이 필요하다.
*   **Reason for Rejection**: Rejected by author: 부모가 매번 옆에서 연다.

#### Alternative F: 평일과 주말에 다른 섹션 구성

*   **Pros**: 등원하지 않는 날에 준비물 확인 같은 항목이 나오지 않는다.
*   **Cons**: 설정이 두 벌이 된다.
*   **Reason for Rejection**: Rejected by author: 주말에도 아침, 외출, 자기 전 루틴이 같다. 해당 없는 항목은 "오늘은 아님" 표시로 처리한다.

#### Alternative G: 앱 안 루틴 편집 화면

*   **Pros**: 코드를 고치지 않고 항목을 바꿀 수 있다.
*   **Cons**: 편집 화면과 저장 구조를 만들어야 한다.
*   **Reason for Rejection**: Rejected by author: 항목을 가끔만 고치므로 설정 파일 수정으로 충분하다.

### 등원 준비 정보

#### Alternative H: 보드에 메모를 직접 입력

*   **Pros**: 구글 연동이 필요 없다.
*   **Cons**: 공지를 캘린더와 보드 두 곳에 넣어야 한다.
*   **Reason for Rejection**: Rejected by author: 휴대폰 에이전트가 올린 공지를 데스크탑 하루 브리핑과 이 보드가 함께 쓰려면 캘린더가 공통 저장소여야 한다.

#### Alternative I: 패널을 빼고 아이패드 기본 캘린더, 날씨 위젯을 사용

*   **Pros**: 연동 코드가 없다. 로그인 문제가 없다.
*   **Cons**: 아이에게 보여줄 준비물 그림이 없다. 보드와 한 화면에 있지 않다.
*   **Reason for Rejection**: Rejected by author: 캘린더 패널을 넣기로 했다.

#### Alternative J: 공개 캘린더에 API 키로 접근

*   **Pros**: 서버와 로그인 없이 브라우저에서 읽을 수 있다.
*   **Cons**: 캘린더를 공개로 바꿔야 한다.
*   **Reason for Rejection**: Rejected by author: 어린이집 공지가 누구에게나 공개된다.

#### Alternative K: 서버 없이 브라우저에서 구글 로그인

*   **Pros**: 서버 쪽 조각이 없다.
*   **Cons**: 접근 토큰이 약 1시간 뒤 만료되어 가끔 여는 앱에서는 열 때마다 로그인 창이 뜰 수 있다. 그 창이 아이 앞에 뜬다.
*   **Reason for Rejection**: Rejected by author: 서버 쪽 조각을 받아들였다.

#### Alternative L: 갱신 토큰을 서버에 보관

*   **Pros**: 캘린더 공유 설정이 필요 없다. 계정의 모든 캘린더를 읽을 수 있다.
*   **Cons**: 필요한 것보다 넓은 범위를 읽는다. 토큰이 끊기면 다시 동의해야 한다. OAuth 앱이 "테스트" 상태면 7일 뒤 만료되는 것으로 알려져 있다(미확인).
*   **Reason for Rejection**: Rejected by author: 서비스 계정 공유를 골랐다. 공유한 캘린더만 읽고 다시 동의할 일이 없다.

#### Alternative M: 비밀 iCal 주소를 서버 함수가 내려받기

*   **Pros**: 구글 클라우드 설정이 필요 없다.
*   **Cons**: 반복 일정을 코드로 펼쳐야 한다. 피드 전체를 매번 내려받는다. 아침에 올린 일정이 늦게 반영될 수 있다(미확인).
*   **Reason for Rejection**: Rejected by author: 서비스 계정 공유를 골랐다. 캘린더 API는 날짜 범위로 조회하고 반복 일정을 펼쳐서 돌려준다.

### 서버와 저장소

#### Alternative N: 구글 Apps Script와 구글 시트

*   **Pros**: 구글 계정 안에서 끝난다. 캘린더 읽기와 기록 저장을 스크립트 하나가 한다.
*   **Cons**: 화면은 다른 곳에 올려야 한다. 시트는 조회와 구조 변경에 약하다.
*   **Reason for Rejection**: Rejected by author: Vercel을 쓴다. 화면과 서버 함수를 한 곳에 두고 이후 확장의 기반으로 삼는다.

#### Alternative O: 비공개 호스팅

*   **Pros**: 화면과 루틴 항목이 외부에 보이지 않는다.
*   **Cons**: 접근 제한 설정이 추가로 필요하다.
*   **Reason for Rejection**: Rejected by author: 공개 호스팅을 받아들인다. 데이터는 암호 문구와 쿠키로 보호한다.

#### Alternative P: Redis(키-값) 저장소

*   **Pros**: 구조가 단순하다. 날짜마다 키 하나에 덧붙이면 된다.
*   **Cons**: 날짜 범위 외의 조회는 코드로 걸러야 한다. 서로 연결된 데이터로 넓힐 때 다시 짜야 한다.
*   **Reason for Rejection**: Rejected by author: Postgres를 골랐다. 표를 추가해 넓힐 수 있다.

#### Alternative Q: Blob에 달마다 JSON 파일

*   **Pros**: 준비할 것이 가장 적다.
*   **Cons**: 두 기기가 동시에 누르면 한쪽 기록이 덮어써진다. 조회 기능이 없다.
*   **Reason for Rejection**: Rejected by author: Postgres를 골랐다.

#### Alternative R: Vite + React와 서버 함수, 또는 프레임워크 없이 TypeScript

*   **Pros**: 화면 묶음이 작다. Vite는 오프라인 동작을 플러그인으로 붙인다.
*   **Cons**: 쿠키 확인을 서버 함수마다 불러 써야 한다. 프레임워크 없이 쓰면 주간·월간 화면과 상태 관리를 손으로 만들어야 한다.
*   **Reason for Rejection**: Rejected by author: Next.js를 골랐다. 화면과 서버 함수가 한 프레임워크 안에 있고 쿠키 확인을 한 곳에서 한다.

### 동작 규칙

#### Alternative S: 첫 화면을 완료 상태로 고르기

끝나지 않은 첫 섹션을 보여주는 방식과, 11시 이후 외출 후 항목이 남아 있으면 외출 후를 보여주는 방식 두 가지를 검토했다.

*   **Pros**: 18시 넘어 귀가해도 외투 걸기와 손 씻기가 먼저 나온다.
*   **Cons**: 아침에 항목 하나를 빠뜨리면 저녁에도 오전이 나온다. 외출하지 않은 날은 부모가 표시하기 전까지 외출 후가 계속 먼저 나온다.
*   **Reason for Rejection**: Rejected by author: 시계만으로 고른다. 맞지 않는 날은 손으로 섹션을 바꾼다.

#### Alternative T: 길게 눌러 되돌리기, 또는 부모 모드에서만 되돌리기

*   **Pros**: 아이가 반복해 눌러도 완료가 풀리지 않는다.
*   **Cons**: 아이가 자기 실수를 직접 고치기 어렵다. 부모 모드 방식은 되돌릴 때마다 단계가 늘어난다.
*   **Reason for Rejection**: Rejected by author: 완료된 버튼을 다시 누르면 되돌린다. 아이가 직접 고칠 수 있다.

#### Alternative U: 21일 연속을 성공 기준으로

*   **Pros**: 정의가 한 줄이다.
*   **Cons**: 하루만 빠져도 처음부터 다시 센다. 아픈 날 하루로 기준이 깨진다.
*   **Reason for Rejection**: Rejected by author: 7일 중 6일 이상 잘 지킨 주가 3주 이어지는 것으로 정했다. 주간 화면의 단위와 같다.

#### Alternative V: Neon의 Postgres

*   **Pros**: 오래 쓰지 않아도 요청이 오면 스스로 깨어난다. 직접 다시 켤 일이 없다.
*   **Cons**: 5분쯤 쓰지 않으면 잠들어 첫 요청이 1초 안팎 늦다. 데이터베이스만 제공해서 가족별 로그인으로 넓힐 때 다른 서비스를 붙여야 한다.
*   **Reason for Rejection**: Rejected by author: Supabase를 골랐다. 매일 여는 앱이라 멈출 일이 드물고, 넓힐 때 로그인 기능을 같은 서비스에서 쓸 수 있다.

#### Alternative W: ARASAAC 픽토그램을 기본 그림으로

*   **Pros**: 글을 못 읽는 아이의 일과표용으로 만든 그림이라 세수, 외투 걸기 같은 행동 그림이 모두 있다.
*   **Cons**: 출처 표시가 필수이고 비상업 용도로만 쓸 수 있다. 그림체가 단순하다.
*   **Reason for Rejection**: Rejected by author: Fluent Emoji를 기본으로 골랐다. ARASAAC은 아이가 못 알아보는 항목의 대체용으로만 남긴다.

#### Alternative X: 직접 찍은 사진

*   **Pros**: 아이가 자기 칫솔과 외투를 가장 잘 알아본다.
*   **Cons**: 저장소가 공개라 집 사진을 넣을 수 없다. 사진을 따로 보관하고 불러오는 구조가 더 필요하다.
*   **Reason for Rejection**: Rejected by author: Fluent Emoji를 골랐다.

### 독서 기록

초안이 정한 것이다. 검토할 때 바꿀 수 있다.

#### Alternative Y: 녹음을 서버로 보내 음성 인식 서비스와 언어 모델로 정리

자유롭게 말한 내용을 서버가 글자로 바꾸고, 언어 모델이 제목과 한 줄을 뽑아낸다.

*   **Pros**: 한 번만 말하면 된다. 말이 길어도 한 줄로 줄여 준다. 홈 화면 앱에서도 녹음은 된다.
*   **Cons**: 아이 목소리가 외부 서비스로 나간다. 새 비밀 값과 사용 요금이 생긴다. 네트워크가 없으면 남길 수 없다. 모델이 말하지 않은 내용을 지어낼 수 있다.
*   **Reason for Rejection**: 초안이 정함. 기기의 음성 인식으로 두 칸을 각각 말하는 방식이 비밀 값과 비용 없이 같은 결과를 낸다. Q8에서 홈 화면 앱의 음성 인식이 막혀 있다고 확인되면 다시 검토한다.

#### Alternative Z: 루틴 버튼 "책 읽기"에 기록을 붙이기

*   **Pros**: 탭이 늘지 않는다. 누름 한 번으로 완료와 기록이 함께 남는다.
*   **Cons**: `routine_events`에 글자 열이 생기고, 완료 계산이 글자 입력에 묶인다. 하루에 여러 권을 남기기 어렵다.
*   **Reason for Rejection**: 초안이 정함. 독서 기록은 완료 계산과 무관한 별도 기록이라 표와 탭을 따로 둔다.

#### Alternative AA: 고칠 수 있는 표(수정, 삭제)

*   **Pros**: 줄 하나가 기록 하나라 읽기 쉽다.
*   **Cons**: 오프라인에서 쌓였다가 늦게 도착한 요청의 순서를 따져야 한다. 누름과 다른 전송 방식이 하나 더 생긴다.
*   **Reason for Rejection**: 초안이 정함. 누름과 같은 덧붙이기 방식이면 전송 대기 줄을 그대로 쓴다.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **보안과 개인정보.**
    *   캘린더 일정과 기록은 쿠키가 있는 요청에만 돌려준다.
    *   암호 문구는 길고 무작위인 값을 쓴다. 틀린 시도에는 1초 늦게 답한다. 시도 횟수 제한은 두지 않는다.
    *   서비스 계정 키가 샌 것으로 의심되면 구글 클라우드에서 키를 폐기하고 새 키를 환경 변수에 넣는다. 암호 문구가 샌 것으로 의심되면 암호 문구와 쿠키 서명용 비밀 값을 함께 바꾼다. 서명 값을 바꾸면 기존 쿠키가 모두 무효가 된다.
    *   공개 저장소에는 아이의 이름과 사진을 넣지 않는다. 루틴 항목 이름은 공개된다.
    *   서버 함수의 오류 응답에는 키, 연결 문자열, 일정 내용을 넣지 않는다.
*   **성능.** 버튼을 누른 뒤 완료 표시까지 1초 안. 이 값은 서버와 무관하게 지켜져야 한다. 옆 패널은 5초 안에 내용 또는 실패 표시를 보여준다.
*   **배포와 되돌리기.** Vercel의 이전 배포로 되돌린다. 표 구조를 바꾸는 배포는 이전 화면 코드가 새 표에서도 동작하도록 열을 추가하는 방식으로만 한다.

--------------------------------------------------------------------------------

### Future Improvements

*   **가정 내 LifeOS.** 가족 각자의 일정 화면과 루틴 관리 화면. 여러 사용자와 로그인이 필요해지는 시점에 암호 문구 방식을 바꾼다.
*   **일정을 그림으로.** 휴대폰 에이전트가 일정에 정해진 표식을 붙이면 보드가 준비물 그림으로 바꿔 아이에게 보여준다.
*   **저녁에 내일 일정 보여주기.** 오후 섹션에서는 다음 날 일정을 보여준다.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### 도구 선택

답이 사실상 하나인 선택은 초안이 정했다.

*   **언어와 패키지 관리.** TypeScript(엄격 모드), pnpm.
*   **입력 검증.** zod. 서버 함수의 요청 본문, 환경 변수, 외부 서비스 응답을 검증한다.
*   **테스트.** 단위 테스트는 Vitest, 화면 흐름 테스트는 Playwright.
*   **기기 저장소.** IndexedDB를 `idb-keyval`로 쓴다.
*   **구글 호출.** `google-auth-library`로 서비스 계정 토큰을 받고, 캘린더 API는 `fetch`로 부른다.
*   **Postgres 연결.** Supabase의 Postgres에 SQL로 직접 붙는다. 드라이버는 `postgres`(postgres.js)를 쓰고, 서버 함수가 요청마다 새로 뜨므로 Supabase가 주는 연결 풀 주소(트랜잭션 방식)를 연결 문자열로 쓴다. 이 방식에서 필요한 드라이버 설정은 작업 순서 0에서 확인한다 [확인 필요]. Supabase 전용 클라이언트는 쓰지 않는다. 접근 코드는 `eventsRepository.ts` 한 파일에 가둔다.
*   **서비스 워커.** Next.js용 도구를 쓴다. 후보는 `@serwist/next`이며 Q7 시험 뒤 확정한다.
*   **그림.** Fluent Emoji의 SVG 그림을 `public/pictures/`에 넣는다. 세수는 비누, 외투 걸기는 옷걸이, 엘리하이는 태블릿 그림을 쓴다. 아이가 못 알아보는 항목만 ARASAAC 픽토그램으로 바꾸고, 그 경우 `LICENSES.md`에 출처 표시와 비상업 조건을 적는다.

### 작업 순서

0.  **만들기 전 확인(반나절).** 아래 네 가지가 되지 않으면 구조를 다시 정해야 한다.
    *   개인 구글 캘린더를 서비스 계정에 공유하고 서버 함수에서 오늘 일정을 읽는다(Q1).
    *   Supabase 프로젝트를 만들어 Vercel 서버 함수에서 연결 풀 주소로 읽고 쓰는지 보고, 무료 요금제의 멈춤 기준과 용량을 확인한다.
    *   아이패드에서 홈 화면에 추가한 뒤 쿠키가 유지되는지, 다시 열었을 때 페이지가 이어지는지 본다(Q5).
    *   Next.js 빌드에 서비스 워커를 붙여 비행기 모드에서 화면이 뜨는지 본다(Q7).
1.  날짜 규칙과 계산 규칙(순수 함수)과 그 테스트.
2.  루틴 설정, 보드 화면, 기기 저장소. 이 시점에 서버 없이 보드가 동작한다.
3.  암호 문구, 쿠키, 요청 앞단 확인.
4.  표 생성, `/api/events`, 전송 대기 줄.
5.  기록 화면(주간, 월간, 섹션 완료 때 겹침).
6.  `/api/calendar`, `/api/weather`, 옆 패널.
7.  부모 메뉴, 오프라인, 배포.

각 단계는 테스트를 먼저 쓰고 구현한다.

### Target Files to Create/Modify

저장소가 비어 있으므로 모든 파일은 새로 만든다.

#### 프로젝트 설정

#### 1. `package.json` (Create)

*   **Type / Scope**: 빌드 설정
*   **Proposed Changes**: 의존성과 스크립트(`dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `db:migrate`)를 정의한다. 빌드와 검증 명령의 진입점이다.

#### 2. `tsconfig.json` (Create)

*   **Type / Scope**: TypeScript 설정
*   **Proposed Changes**: 엄격 모드를 켜고 `@/`를 `src/`로 잇는 경로 별칭을 둔다. 날짜와 상태 계산의 타입 오류를 빌드에서 잡기 위해서다.

#### 3. `next.config.ts` (Create)

*   **Type / Scope**: Next.js 설정
*   **Proposed Changes**: 서비스 워커 도구를 연결하고 보안 응답 헤더(콘텐츠 보안 정책, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`)를 설정한다.

#### 4. `eslint.config.mjs` (Create)

*   **Type / Scope**: 정적 분석 설정
*   **Proposed Changes**: Next.js와 TypeScript 규칙을 켠다. `console.log`를 금지한다.

#### 5. `vitest.config.ts` (Create)

*   **Type / Scope**: 단위 테스트 설정
*   **Proposed Changes**: 경로 별칭, 커버리지 80% 기준, `src/lib/`와 `src/hooks/`를 측정 대상으로 지정한다.

#### 6. `playwright.config.ts` (Create)

*   **Type / Scope**: 화면 흐름 테스트 설정
*   **Proposed Changes**: 아이패드 가로 화면 크기(1180×820)와 WebKit을 기본으로 하고, 시간대를 `Asia/Seoul`로 고정한다.

#### 7. `.env.example` (Create)

*   **Type / Scope**: 환경 변수 견본
*   **Proposed Changes**: 필요한 변수 이름만 적는다: `BOARD_PASSPHRASE`, `SESSION_SECRET`, `GOOGLE_SERVICE_ACCOUNT_KEY`, `GOOGLE_CALENDAR_ID`, `DATABASE_URL`. 값은 넣지 않는다.

#### 8. `.gitignore` (Create)

*   **Type / Scope**: 저장소 설정
*   **Proposed Changes**: `.env*`(견본 제외), 빌드 결과물, 테스트 결과물을 제외한다. 비밀 값이 공개 저장소에 올라가지 않게 한다.

#### 9. `README.md` (Create)

*   **Type / Scope**: 문서
*   **Proposed Changes**: 설치와 실행, 환경 변수 설명, 서비스 계정을 만들고 캘린더를 공유하는 절차, 아이패드에서 홈 화면에 추가한 뒤 암호 문구를 입력하는 순서, 비밀 값을 바꾸는 절차, 캘린더 일정 형식의 약속을 적는다.

#### 날짜와 계산 규칙

#### 10. `src/lib/day/seoulDay.ts` (Create)

*   **Type / Scope**: 순수 함수 모듈
*   **Proposed Changes**: `toRoutineDay(instant): string`은 Asia/Seoul에서 04:00을 경계로 한 `YYYY-MM-DD`를 돌려준다. `toCalendarDay(instant): string`은 Asia/Seoul 달력 날짜를 돌려준다. `weekOf(day): { start, end, days }`는 월요일 시작 주를 돌려준다. UTC 날짜 오류를 한 곳에서 막기 위해서다.

#### 11. `src/lib/day/sectionForTime.ts` (Create)

*   **Type / Scope**: 순수 함수 모듈
*   **Proposed Changes**: `sectionForTime(instant, boundaries): SectionId`. 04:00~11:00 오전, 11:00~18:00 외출 후, 그 외 오후. 경계는 설정에서 받는다.

#### 12. `src/lib/day/seoulDay.test.ts`, `src/lib/day/sectionForTime.test.ts` (Create)

*   **Type / Scope**: 단위 테스트
*   **Proposed Changes**: 07:00 KST가 당일로 계산되는지, 00:10이 전날로 계산되는지, 03:59와 04:00의 경계, 10:59·11:00·17:59·18:00의 섹션, 주의 시작과 끝을 확인한다.

#### 13. `src/lib/routine/types.ts` (Create)

*   **Type / Scope**: 타입 정의
*   **Proposed Changes**: `SectionId`, `ItemId`, `EventKind`(done, undo, skip, unskip, rest, unrest), `RoutineEvent`, `DayConfig`, `ItemState`, `SectionState`, `DayState`(kept, missed, rest, future), `WeekState`(kept, missed, skipped)를 읽기 전용 타입으로 정의한다.

#### 14. `src/lib/routine/deriveDay.ts` (Create)

*   **Type / Scope**: 순수 함수 모듈
*   **Proposed Changes**: `deriveDay(events, dayConfig, today): DayState와 섹션별 상태`. 기술 계획의 계산 규칙을 구현한다. 보드의 섹션 완료 판정과 기록 화면이 같은 함수를 쓴다.

#### 15. `src/lib/routine/deriveWeeks.ts` (Create)

*   **Type / Scope**: 순수 함수 모듈
*   **Proposed Changes**: `deriveWeek(dayStates): WeekState`와 `keptWeekStreak(weeks): number`. 쉬는 날이 3일 이상인 주는 건너뛰고, 잘 지킨 주가 이어진 수를 센다.

#### 16. `src/lib/routine/deriveDay.test.ts`, `src/lib/routine/deriveWeeks.test.ts` (Create)

*   **Type / Scope**: 단위 테스트
*   **Proposed Changes**: 완료 뒤 되돌림, "오늘은 아님"으로 뺀 항목이 있는 섹션의 완료, 모든 항목이 해당 없음인 섹션, 누름이 없는 지난 날, 쉬는 날, 6일 지킨 주와 5일 지킨 주, 건너뛰는 주를 사이에 둔 이어짐, 같은 `id`가 두 번 들어온 경우를 확인한다.

#### 설정

#### 17. `src/config/routine.ts` (Create)

*   **Type / Scope**: 설정 모듈
*   **Proposed Changes**: 세 섹션과 항목 14개의 식별자, 표시 이름, 그림 경로, 섹션 경계 시각을 상수로 둔다. 루틴을 고칠 때 손대는 유일한 파일이다.

#### 18. `src/config/weatherRules.ts` (Create)

*   **Type / Scope**: 설정 모듈
*   **Proposed Changes**: 영등포 좌표, 예보 시간대(08:00~19:00), 우산·외투·겉옷·마스크의 기준값을 상수로 둔다.

#### 19. `src/lib/env.ts` (Create)

*   **Type / Scope**: 서버 전용 모듈
*   **Proposed Changes**: 환경 변수를 zod로 검증해 타입이 있는 값으로 내보낸다. 빠진 값이 있으면 어느 변수가 없는지 이름만 담은 오류를 낸다. 암호 문구는 최소 길이를 검사한다.

#### 보호

#### 20. `src/lib/auth/session.ts` (Create)

*   **Type / Scope**: 서버 전용 모듈
*   **Proposed Changes**: `isPassphraseValid(input): boolean`은 길이 차이로 시간이 달라지지 않는 방식으로 비교한다. `createSessionToken(now): string`과 `verifySessionToken(token, now): boolean`은 `SESSION_SECRET`으로 서명한 값을 만들고 확인한다.

#### 21. `src/lib/auth/session.test.ts` (Create)

*   **Type / Scope**: 단위 테스트
*   **Proposed Changes**: 맞는 문구와 틀린 문구, 변조된 토큰, 만료된 토큰, 다른 서명 값으로 만든 토큰을 확인한다.

#### 22. `src/middleware.ts` (Create)

*   **Type / Scope**: Next.js 요청 앞단
*   **Proposed Changes**: `/api/unlock`을 뺀 `/api/*` 요청에서 쿠키를 확인하고, 없거나 틀리면 401을 돌려준다. 쿠키 확인을 한 곳에 둔다.

#### 23. `src/app/api/unlock/route.ts` (Create)

*   **Type / Scope**: 서버 함수
*   **Proposed Changes**: `POST`. 본문을 검증하고 문구를 비교한다. 맞으면 쿠키(`HttpOnly`, `Secure`, `SameSite=Lax`, 400일)를 심는다. 틀리면 1초 뒤 401.

#### 24. `src/app/unlock/page.tsx` (Create)

*   **Type / Scope**: 화면
*   **Proposed Changes**: 암호 문구 입력 칸 하나와 확인 버튼. 서버 함수가 401을 돌려주면 보드와 부모 메뉴가 이 화면으로 안내한다.

#### 서버 저장소와 서버 함수

#### 25. `db/migrations/001_init.sql` (Create)

*   **Type / Scope**: 표 정의
*   **Proposed Changes**: `routine_events`와 `day_configs` 표, `routine_events(day)` 색인, `kind`와 `section` 값 제약을 만든다.

#### 26. `scripts/migrate.ts` (Create)

*   **Type / Scope**: 실행 스크립트
*   **Proposed Changes**: `db/migrations/`의 파일을 순서대로 한 번씩 적용한다. 적용한 파일 이름을 표에 기록한다.

#### 27. `src/lib/db/eventsRepository.ts` (Create)

*   **Type / Scope**: 서버 전용 모듈
*   **Proposed Changes**: `insertEvents(events)`, `findEventsByDayRange(from, to)`, `upsertDayConfig(day, items)`, `findDayConfigs(from, to)`. 값을 매개변수로 넘기는 질의만 쓴다. Postgres에 닿는 코드를 이 파일에 가둔다.

#### 28. `src/lib/api/schemas.ts` (Create)

*   **Type / Scope**: 검증 모듈
*   **Proposed Changes**: 누름 묶음, 날짜 범위, 암호 문구 본문의 zod 정의. 식별자는 설정 파일에 있는 값만 허용하고, `day`는 서버가 받은 시각에서 앞뒤 2일 안이어야 한다.

#### 29. `src/lib/api/response.ts` (Create)

*   **Type / Scope**: 서버 전용 모듈
*   **Proposed Changes**: 모든 서버 함수가 같은 모양(`ok`, `data`, `error`)으로 답하도록 하는 도우미. 오류 응답에는 사유 코드만 넣고 내부 내용은 서버 로그에 남긴다.

#### 30. `src/app/api/events/route.ts` (Create)

*   **Type / Scope**: 서버 함수
*   **Proposed Changes**: `POST`는 누름 묶음을 검증해 저장하고 받은 `id` 목록을 돌려준다. `GET`은 날짜 범위(최대 62일)의 누름과 `day_configs`를 돌려준다.

#### 31. `src/lib/calendar/googleCalendar.ts` (Create)

*   **Type / Scope**: 서버 전용 모듈
*   **Proposed Changes**: `fetchTodayEvents(calendarDay): TodayEvent[]`. 서비스 계정 토큰을 받아 지정한 캘린더의 그날 일정을 읽고, 응답을 zod로 검증해 제목, 종일 여부, 시작 시각만 남긴다.

#### 32. `src/lib/calendar/googleCalendar.test.ts` (Create)

*   **Type / Scope**: 단위 테스트
*   **Proposed Changes**: 종일 일정과 시간 지정 일정, 일정이 없는 날, 구글이 오류를 돌려준 경우, 예상과 다른 응답 모양을 `fetch`를 대체해 확인한다.

#### 33. `src/app/api/calendar/route.ts` (Create)

*   **Type / Scope**: 서버 함수
*   **Proposed Changes**: `GET`. 오늘 일정과 가져온 시각을 돌려준다. 실패하면 502와 사유 코드.

#### 34. `src/lib/weather/forecast.ts` (Create)

*   **Type / Scope**: 서버 전용 모듈
*   **Proposed Changes**: `fetchOutingForecast(calendarDay): Forecast`. 날씨 서비스에서 시간별 강수 확률, 체감 온도, 초미세먼지를 받아 예보 시간대의 최댓값과 범위로 줄인다. 응답을 zod로 검증한다.

#### 35. `src/lib/weather/toPictures.ts` (Create)

*   **Type / Scope**: 순수 함수 모듈
*   **Proposed Changes**: `toPictures(forecast, rules): PictureId[]`. 예보를 우산, 두꺼운 외투, 얇은 겉옷, 마스크 그림 목록으로 바꾼다. 예보가 없으면 "모름" 그림 하나를 돌려준다.

#### 36. `src/lib/weather/forecast.test.ts`, `src/lib/weather/toPictures.test.ts` (Create)

*   **Type / Scope**: 단위 테스트
*   **Proposed Changes**: 기준값 바로 아래와 바로 위, 여러 그림이 함께 나오는 날, 예보가 없는 경우, 예상과 다른 응답 모양을 확인한다.

#### 37. `src/app/api/weather/route.ts` (Create)

*   **Type / Scope**: 서버 함수
*   **Proposed Changes**: `GET`. 예보 요약과 그림 목록, 가져온 시각을 돌려준다. 30분 동안 같은 결과를 재사용한다. 실패하면 502.

#### 기기 쪽 상태

#### 38. `src/lib/client/eventQueue.ts` (Create)

*   **Type / Scope**: 브라우저 전용 모듈
*   **Proposed Changes**: `enqueue(event)`, `flush()`, `pendingCount()`. 누름을 IndexedDB에 넣고, 네트워크가 되면 묶어서 보내고, 서버가 받았다고 답한 것만 지운다. 401이면 보내기를 멈추고 암호 문구 입력이 필요하다고 알린다.

#### 39. `src/lib/client/todayStore.ts` (Create)

*   **Type / Scope**: 브라우저 전용 모듈
*   **Proposed Changes**: 오늘 날짜의 누름 목록을 IndexedDB에 저장하고 읽는다. 날짜가 바뀌면 지난 날의 내용을 지운다. 앱을 다시 열었을 때 오늘 누른 것을 서버 없이 복원한다.

#### 40. `src/lib/client/eventQueue.test.ts`, `src/lib/client/todayStore.test.ts` (Create)

*   **Type / Scope**: 단위 테스트
*   **Proposed Changes**: 오프라인에서 쌓였다가 온라인에서 한 번만 전송되는지, 일부만 성공했을 때 나머지가 남는지, 전송 중 실패 뒤 다시 보내는지, 날짜가 바뀌면 지난 상태가 지워지는지 확인한다.

#### 41. `src/hooks/useRoutineClock.ts` (Create)

*   **Type / Scope**: React 훅
*   **Proposed Changes**: 현재 루틴 날짜와 첫 화면 섹션을 돌려준다. 화면이 다시 보일 때(`visibilitychange`, `pageshow`) 다시 계산한다. 날짜가 같으면 손으로 바꾼 섹션을 유지한다.

#### 42. `src/hooks/useRoutineDay.ts` (Create)

*   **Type / Scope**: React 훅
*   **Proposed Changes**: 오늘의 누름 목록과 계산된 상태를 돌려주고, `press(itemId)`, `toggleSkip(itemId)`, `toggleRest()`를 제공한다. `press`는 마지막 누름 뒤 1.5초 안의 같은 항목 접촉을 무시한다. 누름은 `todayStore`와 `eventQueue`에 함께 넣는다.

#### 43. `src/hooks/usePanelData.ts` (Create)

*   **Type / Scope**: React 훅
*   **Proposed Changes**: 일정과 날씨를 각각 불러와 상태(불러오는 중, 내용 있음, 비어 있음, 가져오지 못함)와 가져온 시각을 돌려준다. 화면이 다시 보일 때 다시 부른다.

#### 44. `src/hooks/useHistory.ts` (Create)

*   **Type / Scope**: React 훅
*   **Proposed Changes**: 날짜 범위의 누름을 받아 날짜별, 주별 상태와 이어진 잘 지킨 주의 수를 돌려준다.

#### 45. `src/hooks/useRoutineClock.test.ts`, `src/hooks/useRoutineDay.test.ts` (Create)

*   **Type / Scope**: 단위 테스트
*   **Proposed Changes**: 화면이 다시 보일 때 날짜가 바뀌는지, 손으로 바꾼 섹션이 유지되는지, 1.5초 안의 반복 접촉이 무시되는지, 다시 누르면 되돌려지는지 확인한다.

#### 화면

#### 46. `src/app/layout.tsx` (Create)

*   **Type / Scope**: 화면 틀
*   **Proposed Changes**: 문서 언어, 화면 크기 설정, 홈 화면 앱 설정(전체 화면, 아이콘), 글꼴과 전역 스타일을 건다.

#### 47. `src/app/manifest.ts` (Create)

*   **Type / Scope**: 웹앱 설정
*   **Proposed Changes**: 앱 이름, 아이콘, 가로 방향, 전체 화면 표시를 정의한다. 홈 화면에 추가했을 때 주소창 없이 열리게 한다.

#### 48. `src/app/page.tsx` (Create)

*   **Type / Scope**: 화면
*   **Proposed Changes**: 섹션 탭, 보드, 옆 패널, 섹션 완료 겹침, 부모 메뉴를 배치한다. 기록 탭을 고르면 보드 자리에 기록 화면을 보여준다.

#### 49. `src/styles/tokens.css`, `src/styles/global.css` (Create)

*   **Type / Scope**: 스타일
*   **Proposed Changes**: 색, 글자 크기, 간격, 전환 시간을 CSS 변수로 정의한다. 확대, 글자 선택, 길게 눌렀을 때 뜨는 메뉴, 당겨서 새로고침을 막는 전역 규칙을 둔다. 움직임 줄이기 설정을 따른다.

#### 50. `src/components/board/Board.tsx`, `src/components/board/RoutineButton.tsx`, `src/components/board/SectionTabs.tsx`, `src/components/board/board.css` (Create)

*   **Type / Scope**: 화면 부품
*   **Proposed Changes**: `Board`는 현재 섹션의 버튼을 격자로 놓는다. `RoutineButton`은 그림, 작은 글자, 완료 도장, "오늘은 아님" 상태를 그리고 `button` 요소로 만든다. `SectionTabs`는 그림 탭 네 개다. 누름 반응은 `transform`과 `opacity`만 움직인다.

#### 51. `src/components/side-panel/SidePanel.tsx`, `src/components/side-panel/WeatherPictures.tsx`, `src/components/side-panel/TodayEvents.tsx`, `src/components/side-panel/side-panel.css` (Create)

*   **Type / Scope**: 화면 부품
*   **Proposed Changes**: 날씨 그림과 오늘 일정 목록을 네 가지 상태로 그린다. 가져온 시각을 표시한다. 날씨 그림은 누르는 요소가 아니다.

#### 52. `src/components/history/WeekGrid.tsx`, `src/components/history/MonthGrid.tsx`, `src/components/history/HistoryView.tsx`, `src/components/history/CompletionOverlay.tsx`, `src/components/history/history.css` (Create)

*   **Type / Scope**: 화면 부품
*   **Proposed Changes**: `WeekGrid`는 날짜 7개에 섹션 세 줄을 그린다. `MonthGrid`는 날짜별 상태를 그림으로 그린다. `HistoryView`는 주간과 월간을 전환하고 이어진 잘 지킨 주의 수를 보여준다. `CompletionOverlay`는 섹션 완료 때 `WeekGrid`를 보드 위에 겹쳐 보여주고 누르면 닫힌다.

#### 53. `src/components/parent-menu/ParentMenu.tsx`, `src/components/parent-menu/parent-menu.css` (Create)

*   **Type / Scope**: 화면 부품
*   **Proposed Changes**: 톱니 그림을 2초 누르면 열린다. 항목별 "오늘은 아님", "쉬는 날", 암호 문구 다시 입력으로 가는 길, 보내지 못한 누름의 수, 최근 오류, 빌드 버전을 보여준다.

#### 54. `src/app/sw.ts` (Create)

*   **Type / Scope**: 서비스 워커
*   **Proposed Changes**: 화면 파일과 그림을 기기에 저장해 네트워크 없이 보드를 띄운다. `/api/*`는 저장하지 않는다. 새 빌드는 내려받아 두었다가 다음에 열 때 적용한다.

#### 55. `public/pictures/*.svg`, `public/icons/*`, `public/pictures/LICENSES.md` (Create)

*   **Type / Scope**: 그림 자산
*   **Proposed Changes**: 루틴 항목 14개, 섹션 탭 4개, 완료 도장, 날씨 준비물 5개(우산, 두꺼운 외투, 얇은 겉옷, 마스크, 모름), 기록 칸 상태 4개, 홈 화면 아이콘. `LICENSES.md`에 각 그림의 출처와 라이선스를 적는다.

#### 화면 흐름 테스트

#### 56. `e2e/board.spec.ts` (Create)

*   **Type / Scope**: 화면 흐름 테스트
*   **Proposed Changes**: CUJ 1, 2, 5를 확인한다. 시각을 고정해 07:30에 오전이 뜨는지, 누르면 도장이 붙는지, 다시 누르면 풀리는지, "오늘은 아님" 뒤 나머지를 누르면 주간 기록이 겹쳐 뜨는지, 네트워크를 끊어도 누름이 되는지 본다.

#### 57. `e2e/panel.spec.ts` (Create)

*   **Type / Scope**: 화면 흐름 테스트
*   **Proposed Changes**: CUJ 3, 4를 확인한다. 서버 함수 응답을 대체해 일정과 우산 그림이 보이는지, 502일 때 "가져오지 못함"이 보이고 보드는 동작하는지 본다.

#### 58. `e2e/history.spec.ts`, `e2e/unlock.spec.ts` (Create)

*   **Type / Scope**: 화면 흐름 테스트
*   **Proposed Changes**: CUJ 6, 7을 확인한다. 3주치 누름을 대체해 월간 화면의 칸 상태와 이어진 주의 수를 보고, 틀린 문구와 맞는 문구의 결과를 본다.

### Verification Plan

*   **Compilation/Build**: `pnpm build`
*   **Unit Tests**: `pnpm test` (Vitest)
*   **Static Analysis & Linting**: `pnpm lint`, `pnpm typecheck`
*   **Test Coverage Requirement**: `src/lib/`와 `src/hooks/`에서 줄 기준 80% 이상
*   **E2E/Integration**: `pnpm test:e2e` (Playwright, WebKit, 1180×820과 820×1180)
*   **실제 기기 확인(자동화하지 않음)**:
    *   홈 화면에 추가한 뒤 암호 문구를 입력하고, 다음 날 다시 열어 묻지 않는지 본다.
    *   비행기 모드에서 버튼을 누르고, 네트워크를 켠 뒤 다른 기기의 기록 화면에 나타나는지 본다.
    *   밤에 열어 둔 채 두었다가 다음 날 아침에 열어 빈 보드와 오전 섹션이 뜨는지 본다.
    *   아이가 실제로 눌러 보고, 버튼 크기와 1.5초 무시 시간이 맞는지 본다.
    *   캘린더에 일정을 넣고 몇 분 안에 패널에 보이는지 본다.
*   드라이브를 연결한 뒤 아이패드에서 목소리를 녹음하고, 영상을 찍어 올리고, 둘 다 재생되는지(영상은 되감기 포함), 지우면 드라이브 휴지통으로 가는지 본다.
*   **성공 기준 확인**: 3주 뒤 기록 화면의 이어진 잘 지킨 주의 수가 3인지 본다.

--------------------------------------------------------------------------------

<!-- Provenance: Indicates initial structural drafting via EGM. -->

*Drafted with EGM*
