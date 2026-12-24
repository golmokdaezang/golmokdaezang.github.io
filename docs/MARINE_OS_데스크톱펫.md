# MARINE OS 데스크톱 펫 추가 패치

대상: MARINE_OS_클린리뉴얼.zip (workstation v3) 적용된 저장소.

PowerShell에서 기존 변경 사항을 백업한 뒤 다음을 실행합니다. 별도의 스크립트 실행 정책 변경은 필요하지 않습니다.

    Expand-Archive "$HOME\Downloads\MARINE_OS_데스크톱펫.zip" -DestinationPath "C:\Blog\golmokdaezang.github.io" -Force

이 패치는 index.html, marine-workstation.js, blog/write/index.html 세 파일을 교체하고 펫 전용 JS/CSS와 PNG 6개를 추가합니다. 해당 세 파일에 이후 직접 수정한 내용이 있다면 먼저 백업하여 병합하세요. 기존 데이터베이스, Supabase 구성, 게시글, 방문자 기록 및 구버전 정리 목록을 변경하지 않습니다. SQL 설치 명령도 없습니다.

## 기능
- 환경 설정 상단 바탕화면 캐릭터에서 0~3명 선택, 크기(32/40/48px), 속도, 자동 말풍선 간격, 음식 간격, 캐릭터 간 대화 여부 변경.
- 관리자 설정은 기존 공개 설정 저장 로직을 사용하며 기존 공유 설정 테이블이 연결되어 있으면 모든 방문자에게 기본값으로 반영. 연결되어 있지 않으면 관리자 브라우저에만 적용. 방문자는 자신의 설정을 로컬 스토리지에 저장 가능.
- 캐릭터 클릭, 들어올리기/파닥거림, 놓기, 대기/걷기 네 방향, 쿠잔 취침, 음식 등장/드래그 제공 및 먹기. 키보드로 캐릭터 또는 음식을 활성화할 수도 있음.
- 아카이누: 고추, 키자루: 바나나, 아오키지: 커피. 잘못된 캐릭터에 놓으면 음식은 제자리로 돌아옴.
- 새로 그린 40x48px 셀 스프라이트 시트(캐릭터별 4방향 x 18셀), 20x20px 음식 아이콘. 원본 참고 이미지 자체를 재사용하지 않음.
- 보고서 저장 성공 후 반응. 기존 공적 점수 RPC는 유지. 임무 및 진급 반응은 향후 해당 기능이 구현될 때 성공 이벤트를 발행하면 연동 가능. 아직 구버전에서 제거된 진급/임무 시스템은 이 패치가 복원하지 않음.

연동 이벤트(기존 업무 코드에서 해당 작업 성공 후 한 번 실행):
    window.dispatchEvent(new CustomEvent('marine:activity', {detail:{kind:'mission'}}));
    window.dispatchEvent(new CustomEvent('marine:activity', {detail:{kind:'promotion'}}));

이 이벤트는 화면 반응만 표시하며 DB 변경이나 포인트 지급을 하지 않습니다.

## 테스트
- node --check: 펫 및 workstation JS 통과.
- 독립 DOM 모의 테스트: 설정 정규화, 말풍선, 드래그/놓기, 맞는 음식 제공, 방문자 localStorage 및 관리자 저장 콜백, 진급 시각 이벤트 통과.
- PNG 216셀과 음식 3개 RGBA 크기 확인.
- 실행 환경의 Chromium 실행 파일이 없어 실제 브라우저 및 Supabase 실서버 테스트는 하지 못했습니다. 로컬에서 확인 후 배포하세요.

    cd C:\Blog\golmokdaezang.github.io
    py -m http.server 8000

localhost:8000 접속 후 강력 새로고침. 환경 설정, 캐릭터 상호작용, 기존 글 열람과 관리자 저장을 확인하세요.
