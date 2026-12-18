# FANUC ROBOGUIDE V10 Studio — Offline 3D Simulator & Desktop Installer

단일 오프라인 HTML(`dist/fanuc-roboguide.html`) 및 Windows 설치 마법사(`dist/FANUC-ROBOGUIDE-V10-Setup.exe`)로 동작하는 **FANUC R-30iB Plus / ROBOGUIDE V10** 3D 로봇 오프라인 프로그래밍 시뮬레이터·공정 플러그인·iRVision·예지보전(ZDT)·실기 `.TP ↔ .LS` 배포 통합 솔루션입니다.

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

### 1. ROBOGUIDE V10 모던 리본 UI & 교육/현장 듀얼 UX
- **6단계 워크플로우 리본 탭**: `1. 홈·셀구성` → `2. 공정 플러그인` → `3. iRVision·트래킹` → `4. 경로·최적화` → `5. ZDT 예지보전` → `6. 실기 배포·교육`
- **상시 고정 조작반**: 어떤 리본 탭에서도 `T1/T2/AUTO`, `▶ 자동시작`(RSR/PNS 실기 규약), `⚡ 선택실행`(교육·데모용 1클릭 실행), `HOLD`, `ABORT`, `RESET`, `E-STOP`, 사이클 타임 확인 가능
- **다크 스튜디오 / 라이트(공장·강의실) 테마** 전환, 통일된 SVG 아이콘, **신입사원 교육모드**(도구 툴팁 가이드), **1인칭 워크스루(VR 시야 검증)** 카메라, 설비 **빠른 드래그앤드롭 배치**

### 2. 지원 FANUC 6축 로봇 모델 & R-30iB Plus iPendant
- **4개 기종 실시간 전환**: `M-20iB/25`, `M-20iD/35`, `ARC Mate 120iD/35`, `LR Mate 200iD/7L`
- **실기 동일 R-30iB Plus iPendant**: 640×480 LCD, 10×7 키패드, `SELECT/EDIT/DATA/I/O/SETUP/STATUS`, 듀얼 화면(`DISP`), 확대/전용/플로팅 모드
- **내장 `.TP ↔ .LS` 바이너리 변환 엔진 (`FanucTpCodec`)** & 3D CAD(`.STL`/`.OBJ`/`.GLB`) 임포터 & 삼각형 메쉬 `SRVO-050` 충돌감지 & 가상 PLC(`Q03UDE`)

### 3. 공정별 전용 플러그인 (`ProcessPlugins`)
- **HandlingPRO**: 자재 이송·픽앤플레이스 자동화
- **WeldPRO**: 아크 용접(작업각·진행각·전압/전류·위빙) + 3D 아크 스파크 & 용접 비드
- **SpotPRO**: 차체 다점 스폿 용접 경로 및 충돌 회피 어프로치
- **PalletPRO**: 표준 적재 패턴 라이브러리(`Block` · `Interlock` · `Pinwheel`) 3D 미리보기 & TP 자동 생성
- **PaintPRO**: 표면 래스터 도장(분사 폭·오버랩·이격거리) + 3D 스프레이 팬 & 도막 시각화
- **iRPickPRO / ChamferingPRO**: 고속 컨베이어 흐름·써지/고갈·2대 로봇 부하 분산(`Robot_1 + Robot_2`) 및 모따기/디버링 힘 제어 경로

### 4. iRVision 비전 센서 & iRPickTool 트래킹 (`VisionSim`)
- **2D 비전**: 가상 카메라 FOV, 무작위 부품 X/Y/Rz 스냅샷 인식 → `PR[50:VR_2D_OFS]` / `R[50]` 자동 기록 및 `VISION_2D_PICK` 보정 픽킹 (기존 V9 `PR[10..21]` 완전 보호)
- **3D 비전(3DV) 빈 피킹**: 청색 패턴 광원 투사 + 3D 깊이맵 스캔 → 최상단 부품 `PR[51:3DV_PICK]` 기록 & `BIN_PICK_3DV` 생성
- **iRPickTool 컨베이어 트래킹**: 이동 부품 실시간 큐 관리 및 써지/고갈 테스트

### 5. 자동화·최적화·예지보전·실기 배포
- **3D 동작 궤적 미리보기** · **CAD-to-Path**(3D 표면 피킹 & 외곽 엣지 자동 추출) · **MotionPRO**(사이클 타임 5~20% 단축 및 원복) · **Profiler**(라인별 병목 분석) · **Reach Check**(IK 도달성 일괄 점검) · **TP Trace**(동작유형/속도/가속도 컬러)
- **ZDT (Zero Downtime)**: DCS 안전 구역 3D 시각화 & 실시간 인터록(`SRVO-402/405`), J1~J6 감속기 토크, 배터리·그리스·서보캡·주행 레일 토크 모니터링
- **4단계 실기 배포 마법사**: 캘리브레이션 점검 → `.LS→.TP` 일괄 컴파일 검증 → USB(`UD1/`) 내보내기 → 현장 T1 안전 시운전 체크리스트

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

# 2. 자동 검증 테스트 (구문·오프라인·9개 V10 TP 바이너리 왕복·DCS·MotionPRO)
node tests/verify_build.js
node tests/verify_v10.js
node tests/verify_register_export.js
node tests/verify_register_downloads.js  # Playwright Chromium 및 WebKit 필요

# 3. Windows NSIS 설치 마법사 (.exe) 빌드
cd desktop
npm.cmd run build
```
