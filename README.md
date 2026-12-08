# FANUC ROBOGUIDE — Web iPendant & 3D Simulator

단일 HTML 파일(`fanuc-roboguide.html`)로 동작하는 **FANUC R-30iB Plus / HandlingTool** 3D 로봇 시뮬레이터 및 실기 호환 `.TP ↔ .LS` 변환기 통합 프로젝트입니다.

---

## 주요 기능

### 1. 지원 FANUC 6축 로봇 모델 (실시간 기종 전환)
| 모델명 | 가반하중 | 최대 리치 | 비고 |
| --- | --- | --- | --- |
| **M-20iB/25** *(기본)* | 25 kg | 1,853 mm | 실기 FANUC J3 연동 (`fanucJ3`) |
| **M-20iD/35** | 35 kg | 1,831 mm | 실기 FANUC J3 연동 |
| **ARC Mate 120iD/35** | 35 kg | 1,831 mm | 실기 FANUC J3 연동 |
| **LR Mate 200iD/7L** | 7 kg | 911 mm | 소형 핸들링 모델 |

### 2. R-30iB Plus iPendant 가상 컨트롤러
- **실기 동일 UI/조작**: `SELECT`, `EDIT`, `DATA` (`R` / `PR` / `SR`), `I/O` (`DI/DO/RI/RO/GI/GO/AI/AO/UI/UO/SI/SO/F`), `SETUP` (`Frames`, `Ref Position`), `STATUS` (`Version ID`, `Alarm`)
- **TP 프로그램 편집 & 문법 검증**:
  - `J / L / C` 모션, `Offset,PR[ ]`, `Tool_Offset,PR[ ]`, `PR[i,j]` 개별 요소 분리 편집, `@` 현재 위치 표시 (`P[n]` / `PR[n]`)
  - `IF / ELSE / ENDIF`, `IF ..., END`, `SELECT ..., END`, `FOR / ENDFOR`, `LBL` 중복 차단·`LBL[*]` 자동 변환, 괄호 복합 수식(`PR[20,2]=R[163]*(R[161]-1)`)
  - 실행 전 종합 문법·라벨·미완성 옵션(`*`)·서브프로그램 재귀 검증 (`validateProgram`)
  - ASCII 전용 입력 강제 및 `Alpha input 1` 대/소문자·기호 실시간 전환
- **그룹신호 (`GI/GO`) 바이너리 매핑** 및 `CONFIG` 설정, **원점(`Ref Pos 1 → UO[7]`)** 자동 출력
- **실시간 감시 패널**: I/O·레지스터 자유 추가/삭제 및 연속 입력, 조작반 `T1/T2/AUTO`, `TP ON/OFF`, `▶ 자동시작` (`RSR0001`/`PNS0001`), `🏠 원점복귀` (`RSR0002`/`PNS0002`)

### 3. 내장 FANUC `.TP ↔ .LS` 바이너리 변환 엔진 (`FanucTpCodec`)
- 외부 프로그램 없이 브라우저 내부에서 **실기 FANUC R-30iB `.TP` 바이너리 ↔ `.LS` 양방향 변환** 지원 (LZSS 압축/해제 포함)
- 실기 호환 패치 반영: `PR[i]=P[j]` (`0x05`), `OVERRIDE=` (`0x18 0x64`), `/POS` 코멘트(`0x21`)·미초기화 포인트·`UF/UT=F`, `!` 주석 32자 자동 절삭
- `파일(File)` 메뉴에서 **선택 프로그램 `.TP` 저장**, **전체 프로그램 `.TP` 폴더 일괄 저장(USB용)**, **실기 `.TP` 드래그 & 드롭 가져오기** 지원

### 4. 3D 워크셀 편집기 · 3D CAD 임포터 · 정밀 충돌감지
- 6종 장애물/설비(`블럭`, `원기둥`, `구`, `테이블`, `안전펜스`, `컨베이어`) 3D 드래그 생성, 3축 회전(`RX/RY/RZ`), 물체 간 면간격 치수 배치·간격 복제
- 7종 그리퍼(EOAT) 및 워크(제품) 편집, 파지/해제 시뮬레이션
- **3D CAD 임포터** (`.STL` / `.OBJ` / `.GLB` 자체 내장 파서) + **실제 삼각형 메쉬 표면 거리 기반 `SRVO-050` 충돌감지** 및 3D 더블클릭 개별 부품 선택

### 5. 가상 PLC 연동 & 전체 상태 `.JSON` 백업/복원
- 미쓰비시 **GX Works2 (`Q03UDE`)** 가상 PLC 엔진 + 실시간 도통 하이라이트 래더 모니터 (`⚡ PLC 연동`)
- 프로그램·포인트·레지스터·프레임·I/O 상태·감시목록·워크셀·3D CAD·PLC 설정까지 단일 `.json` 파일로 완전 저장 및 드래그 & 드롭 복원

---

## 파일 구성
```text
Fanuc-RoboGuide/
├── fanuc-roboguide.html            # 단일 HTML 시뮬레이터 본체 (브라우저로 바로 실행)
├── FANUC_SYSTEM_VARIABLES.md       # FANUC R-30iB 시스템 변수 레퍼런스
├── docs/
│   ├── 2point_palletizing_tp_code.md  # 순수 TP 2점 티칭 자동 등분 팔레타이징 표준 코드
│   └── karel_study_guide.md           # FANUC KAREL (.KL) 입문·작성법 가이드
└── scripts/
    ├── encrypt_roboguide.ps1       # AES-256 + GZip 오프라인 잠금 배포본 빌더
    └── build_locked.bat            # 잠금 배포본 빌드 실행 배치
```

---

## 사용 방법
1. `fanuc-roboguide.html`을 Chrome 또는 Edge로 열면 별도 설치 없이 바로 실행됩니다.
2. 단독 앱 창으로 실행하려면:
   ```cmd
   msedge --app="file:///경로/fanuc-roboguide.html"
   ```
3. 오프라인 잠금 배포본이 필요하면 `scripts/build_locked.bat`를 실행해 6자리 비밀번호와 사용 기간을 지정해 `dist/FANUC-ROBOGUIDE-LOCKED.html`을 생성할 수 있습니다.
