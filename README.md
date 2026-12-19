# FANUC ROBOGUIDE V10 Studio — Offline 3D Simulator & Desktop Installer

브라우저와 Windows에서 오프라인으로 실행하는 6축 로봇 시뮬레이터입니다. 워크셀을 구성하고 iPendant로 교시한 뒤 가상 PLC와 프로그램의 동작을 확인할 수 있습니다. [기종별 외형 자료와 워크셀·DISP 사용법](./docs/workcell.md)

---

## PC·모바일 공용 화면

[PC용 HTML](./dist/fanuc-roboguide.html)과 [모바일 웹용 HTML](./mobile/index.html)은 같은 리본과 iPendant 키 배치를 사용합니다. 휴대폰은 가로로 돌리면 왼쪽에 로봇, 오른쪽에 펜던트가 보입니다. 세로에서는 위아래로 나뉩니다.

- 가운데 막대를 끌어 경계를 옮기거나 눌러 비율을 고르세요. 같은 메뉴에서 **기본 비율로 복귀**할 수 있습니다.
- 돋보기로 LCD를 분리한 뒤 **＋/−**로 확대·축소합니다. LCD와 키패드는 따로 스크롤됩니다. **키패드 → 하단**으로 마지막 줄에 바로 가고, 배율 숫자를 누르면 **100%**로 돌아갑니다.
- **파일 → 내보내기 (TP·LS·VR)**: 원하는 형식을 함께 선택하고, 여러 파일이면 ZIP 하나로 내려받습니다. VR은 R·PR을 따로 선택할 수 있습니다.
- **파일 → R·PR VR 가져오기 (USB 백업)**: 현장 USB에 저장된 NUMREG.VR·POSREG.VR의 값과 코멘트를 미리 본 뒤 시뮬레이터에 적용합니다. [지원 범위와 사용법](./docs/register-export.md#usb-백업-vr-가져오기)
- **파일 → R·PR·SR 레지스터 내보내기**: 번호를 선택해 대조용 CSV·보관용 JSON을 저장합니다. 검증용 LS와 실험용 TP는 R·PR 대입문만 생성하며 생산 설비용이 아닙니다. [형식별 사용법과 제한](./docs/register-export.md)
- 모바일판의 저장 데이터는 이전과 같이 PC판과 구분됩니다. [모바일 사용법과 빌드·검증 안내](./mobile/README.md)

---

## 주요 기능

- **로봇 선택**에서 M-20iB/25, M-20iD/35, ARC Mate 120iD/35, LR Mate 200iD/7L을 전환합니다. LR Mate는 바닥·천장·벽면 설치를 지원합니다. [벽면 장착 방향과 펜던트 PR 확인 방법](docs/workcell.md)을 참고하세요.
- **빠른 배치**에서 설비를 누르거나 3D 화면에 끌어 놓습니다. **워크셀·CAD**에서 치수와 위치를 편집하고 그리퍼, 워크, STL·OBJ·GLB 모델을 관리합니다.
- **iPendant**의 640×480 기본 LCD와 10×7 키패드로 교시합니다. **DISP → Triple**로 창 세 개를 열고 **DISP** 또는 **Ctrl+D**로 전환합니다. 분할 상태에서는 **SHIFT + DISP**로 메뉴를 엽니다.
- **가상 PLC**에서 자동운전, 수동 제어, 로봇 I/O와 래더 상태를 확인합니다. **경로** 탭에서 CAD 표면을 선택하고 궤적을 미리 볼 수 있습니다.

외형은 공개 자료를 참고해 모델링했습니다. 시뮬레이션의 충돌 검사와 파일 변환 결과는 실기에서 검증되지 않았습니다.

---

## 실행 및 설치 방법

### 1. Windows 설치 마법사 (`.exe` — 현장 PC 설치용)
- `dist/FANUC-ROBOGUIDE-V10-Setup.exe`를 실행하여 설치 경로를 선택하고 설치하면 바탕화면 및 시작 메뉴에서 바로 실행할 수 있습니다. (완전 오프라인 동작)

### 2. 단일 오프라인 HTML (신입 교육 배포 / 무설치 실행용)
- `dist/fanuc-roboguide.html` (또는 루트 `fanuc-roboguide.html`)을 Chrome/Edge로 열면 인터넷 연결 없이 즉시 실행됩니다. (`Three.js r128` 내장)

---

## 개발 및 재빌드 명령

```powershell
# 1. 오프라인 단일 HTML 빌드 (dist/fanuc-roboguide.html & fanuc-roboguide.html)
node scripts/build_v10.js
node scripts/build_mobile.js
node scripts/build_mobile.js --check

# 2. 구문, 오프라인 실행, LS·TP 왕복, 기구학, CAD 경로, 레지스터 검증
node tests/verify_build.js
node tests/verify_v10.js
node tests/verify_wall.js
node tests/verify_tablet.js
node tests/verify_register_export.js

# 3. 화면과 조작 검증 (Playwright Chromium 및 WebKit 필요)
node tests/verify_classic.js
node tests/verify_mobile.js
node tests/verify_disp.js
node tests/verify_equipment.js
node tests/verify_panels.js
node tests/verify_register_downloads.js

# 4. Windows NSIS 설치 마법사 빌드 및 실행 확인
cd desktop
npm.cmd ci
npm.cmd run build
npm.cmd run smoke
```
