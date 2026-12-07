# 환수냥이

[환수냥이 열기](https://barrrr3312.github.io/hwansoonyang-preview/)

페트 도감과 랭킹, 환포·판매 계산기를 제공합니다. 명예의 전당에서 랭킹 수집일을 확인할 수 있습니다.

## 신규 페트 도감 등록

비공개 저장소의 패치 감지 작업이 수집한 자료는 환수냥이의 **도감 → 신규 페트 등록 대기**에서 확인합니다. 허용된 GitHub 계정 `barrrr3312`로 로그인한 뒤 **도감에 등록**을 누르면 공개 도감에 반영됩니다. 랭킹 수집은 공개 저장소의 6시간 작업에서 별도로 처리합니다.

### 운영 환경 최초 연결

1. [GitHub OAuth App](https://github.com/settings/developers)을 만들고 홈페이지와 콜백 주소를 각각 `https://hwansoonyang.pages.dev/`, `https://hwansoonyang.pages.dev/api/catalogue-login`으로 지정합니다. 로그인은 공개 계정 ID 확인에 필요한 기본 범위만 요청합니다.
2. [GitHub 세분화 토큰](https://github.com/settings/personal-access-tokens/new)을 만들고 접근 저장소를 비공개 `barrrr3312/hwansoonyang`으로 제한합니다. 저장소 권한은 **Actions → Read-only**로 설정합니다. 토큰이 만료되면 아래의 Cloudflare 시크릿을 갱신합니다.
3. Cloudflare에서 D1 데이터베이스 `hwansoonyang-catalogue`를 만들고 [초기 스키마](server/catalogue.sql)를 실행합니다. Pages 프로젝트 `hwansoonyang`의 프로덕션 설정에서 D1 바인딩 `CATALOGUE_DB`를 해당 데이터베이스에 연결합니다.
4. 같은 환경에 `CATALOGUE_OAUTH_CLIENT_ID`를 변수로 추가하고, `CATALOGUE_OAUTH_CLIENT_SECRET`과 `CATALOGUE_GITHUB_READ_TOKEN`은 시크릿으로 추가합니다. Pages를 다시 배포한 다음 `/api/catalogue`에서 `reviewEnabled`가 `true`인지 확인합니다.

승인 전 자료는 비공개 Actions 아티팩트에서 읽습니다. 공개 도감 API는 D1에 등록된 페트의 도감 데이터만 반환합니다. 승인형 도감 운영을 시작한 뒤 기존 정적 도감을 직접 수정하는 경우에는 `server/static-pet-ids.json`에도 적용된 공식 ID를 반영합니다.
