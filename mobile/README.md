# RoboGuide Mobile

휴대폰과 태블릿에서 로봇을 시뮬레이션하고 가상 펜던트를 조작하는 독립 실행판입니다. 기존 PC판 파일을 바꾸거나 별도 앱을 설치할 필요가 없습니다.

## 열기

최신 **Safari(iPhone·iPad)** 또는 **Chrome(Android 휴대폰·Galaxy Tab)** 에서 [index.html](./index.html)을 제공하는 웹 주소를 여세요. WebGL과 JavaScript가 필요합니다. GitHub의 소스 보기, 메일 첨부 미리 보기, iOS 파일 앱의 미리 보기에서는 실행되지 않을 수 있습니다.

배포할 때는 `mobile/index.html` 한 파일을 정적 웹 서버에 올리고 `text/html; charset=utf-8`로 제공하세요. 별도의 이미지, 외부 스크립트나 CDN은 필요 없습니다. 네트워크 없이 HTML 실행을 허용하는 브라우저에서는 파일 자체를 열어도 됩니다. 홈 화면에 추가하려면 먼저 브라우저에서 웹 주소를 여세요. 홈 화면에 추가해도 오프라인 캐시가 보장되지는 않습니다.

## 1분 시연

1. **실행**을 누릅니다. 첫 실행에서는 `DEMO_01`에 5개 관절 이동이 준비되어 있습니다. 이미 작업 중이라면 프로그램 이름을 누르고 **데모 추가**를 선택하세요. 기존 프로그램을 덮어쓰지 않습니다.
2. 한 손가락으로 회전하고 두 손가락으로 확대·이동합니다. 왼쪽 위 **ISO**에서 정면·측면·위·작업대 시점을 바꿀 수도 있습니다.
3. 3D 화면 오른쪽 위 **확장 아이콘**을 누르면 발표 모드가 됩니다. **일시정지 → 계속**은 멈춘 위치에서 이어집니다. **중단**을 누르면 실행을 끝냅니다.
4. **조그**에서 필요하면 **수동 전환**을 눌러 T1·TP ON으로 바꿉니다. **SHIFT → J1 → +**를 누르고 있다가 놓으세요. 손을 떼거나 버튼 밖으로 옮기면 조그가 멈춥니다. FINE/VFINE에서는 한 번에 한 단계만 움직입니다.
5. **기록 → 새 프로그램에 기록**으로 자세를 저장합니다. **펜던트**에서 EDIT·DATA·SELECT를 사용하고 기본·숫자·기능 키 묶음을 바꿀 수 있습니다. 긴 줄은 옆으로 스크롤하세요.

기종 선택은 왼쪽 위의 기종 이름, 가상 컨트롤러는 상단의 모드 표시에서 엽니다. 실행 중 상단 **RUN**을 누르면 일시정지합니다. 기종을 바꾸면 자세가 초기화되고 작업 셀은 유지됩니다. 기종마다 동작 범위가 다르므로 기존 프로그램과 설비 간섭을 다시 확인하세요.

**도구**에서 작업 셀, CAD, 가상 PLC, I/O, LS·TP 및 JSON 백업을 사용할 수 있습니다. 표면 피킹은 **면 중심·코너 스냅**으로 PC의 Ctrl 키를 대신합니다.

> 교육용 시뮬레이터입니다. 실제 설비를 제어하지 않으며 내보낸 파일의 실제 컨트롤러 호환성과 작동 안전성은 검증되지 않았습니다.

## 데이터와 화면

- PC판과 다른 브라우저 저장 키를 사용합니다. 브라우저·기기 사이에서 자동 동기화되지 않습니다. 비공개 모드, 용량 제한, 대형 CAD, 웹뷰의 파일 접근 제약에 유의하세요. 중요한 작업은 **도구 → 워크셀 백업**으로 보관하고 신뢰할 수 있는 파일만 불러오세요.
- 세로 휴대폰은 3D 화면 아래에 조작부를 둡니다. 가로 휴대폰은 측면 탐색을, 태블릿은 넓은 실행 순서 목록과 가로 분할 화면을 사용합니다. 설정한 기종과 시뮬레이션은 회전해도 유지됩니다.
- 기본 버튼은 48 CSS px 이상을 목표로 하고, 가상 펜던트와 보조 패널은 별도로 조정했습니다. 터치 영역과 보조 패널 배치는 [Apple 버튼 가이드](https://developer.apple.com/design/human-interface-guidelines/buttons), [Android 터치 대상](https://developer.android.com/guide/topics/ui/accessibility/views/apps-views), [Android 적응형 화면](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts)을 참고했습니다. [WebKit의 안전 영역](https://webkit.org/blog/7929/designing-websites-for-iphone-x/)과 [W3C의 드래그 대안](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)을 고려해 화면 가장자리 여백 및 카메라 버튼을 제공합니다.

## 개발·검증

저장소 루트에서 실행합니다. `src/mobile`의 셸·스타일·동작을 수정한 뒤 반드시 단일 HTML을 다시 생성하세요. 기존 `dist/fanuc-roboguide.html`은 읽기 전용 입력입니다. 빌드 시 기존 컨트롤러·3D·LCD 연결 지점이 바뀌면 검토할 수 있도록 중단합니다.

```sh
node scripts/build_mobile.js
node scripts/build_mobile.js --check
node tests/verify_mobile.js
```

마지막 명령은 Node.js에서 Playwright 패키지와 Chromium·WebKit을 사용할 수 있어야 합니다. 별도 실행 파일이 있으면 `CHROMIUM_PATH`, `WEBKIT_PATH`를 지정하세요. `node tests/verify_mobile.js webkit --flows-only`처럼 엔진 또는 범위를 한정할 수 있습니다.

검증은 실제 생성 파일을 여는 브라우저 자동화입니다. 터치 탭, WebGL 렌더링, 카메라, 재생·일시정지·재개·중단, 조그, 위치 기록, 재실행 복원, LS 다운로드·재가져오기, 도구 패널과 기종 전환을 검사합니다. 긴 누름·취소는 포인터 이벤트를 쓰고 전체 경로 검사는 실제 인터프리터의 시간 단계를 진행시킵니다. 화면 크기와 안전 영역은 에뮬레이션으로 확인합니다. 실기기에서 발표하기 전 대상 기기의 브라우저에서 열어 회전, 키보드, 멀티터치, 대용량 모델 성능과 파일 저장을 확인하세요.
