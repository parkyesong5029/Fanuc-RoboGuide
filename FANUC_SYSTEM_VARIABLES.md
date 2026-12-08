# FANUC R-30iB Plus 시스템 변수 완전 사전 (1 ~ 834번) & BG Logic 설정 기준

- **실기 기준**: FANUC R-30iB Plus (`V9.40575`, 제품 ID `YH54000`, 4000cc 현장 로봇 56장 실사 판독)
- **총 등록 시스템 변수**: **834개** (`#1 $AAVM_GRP` ~ `#834 $ZZZ`)
- **작성 목적**: 사용자가 "이런 기능을 변수 처리할 거야"라고 요청할 때 정확한 FANUC 시스템 변수명·하위 필드·동작 방식을 즉시 찾아 시뮬레이터/현장 프로그램에 반영하기 위한 기준 사전

---

## 1. 실제 FANUC `Background logic` 설정창 규격 (실사 `01`·`02` 확인)

- **메뉴 경로**: `MENU → SETUP (1) → 0 -- NEXT -- → SETUP (2) → 4 BG Logic`
- **화면 제목**: `Background logic`
- **상단 상태줄**: `Normal mode scan time:    4msec     1/8`
- **컬럼 구성**: `번호(1~8)` | `PROGRAM` *(14자 초과 시 끝에 `>` 표시)* | `STATUS` (`Running` / `Stop` / `Error`) | `MODE` (`Normal` / `High`)
- **하단 전체명 표시줄**: `>BG_LOGIC_AUTO_SPEED` *(커서가 위치한 슬롯의 전체 프로그램명 표시)*
- **소프트키 (F1~F5)**: `F1 [ TYPE ]` | `F2 RUN` | `F3 STOP` | `F4 [CHOICE]` | `F5 CLEAR`
- **4000cc 실기 가동 중 BG 프로그램 3개**:
  1. `BG_LOGIC_AUTO_SPEED` (`Running`, `Normal`) — 자동 운전 시 속도/오버라이드 제어
  2. `BG_LOGIC_REGIS...` (`Running`, `Normal`) — 레지스터·신호 연동
  3. `BG_LOGIC_MOVE_...` (`Running`, `Normal`) — 로봇 실제 이동 중(`$MOR_GRP[1].$ROB_MOVE`) `DO[1]` 출력 등

---

## 2. 현장 BG Logic · 자동화 핵심 시스템 변수 빠른 찾기 (주요 하위 필드 포함)

| 용도 / 분야 | 번호 | 시스템 변수 / 주요 하위 필드 | 설명 | BG/TP 활용 예시 |
| --- | --- | --- | --- | --- |
| **전체 속도(%)** | #360 | `$MCR.$GENOVERRIDE` | 팬던트 우측 상단 전체 오버라이드 (0~100%) | `$MCR.$GENOVERRIDE=100` 또는 `=R[10]` |
| **프로그램 속도(%)** | #361 | `$MCR_GRP[1].$PRGOVERRIDE` | 그룹 1 프로그램 속도 배율 (0~100%) | `$MCR_GRP[1].$PRGOVERRIDE=100` |
| **오버라이드 증감/선택** | #445, #447, #49, #254 | `$OVRDSLCT`, `$OVRD_RATE`, `$AUTOMODE_OV`, `$GENOV_ENB` | 외부 DI 속도 선택, `+%/-%` 증감폭(5%), AUTO 전환 시 속도 복원, 오버라이드 활성 | `AUTO` 모드 속도 자동 전환 |
| **T1/T2 속도 제한** | #420, #691, #692 | `$MSKT1MOTLIM`, `$T2MODE_LIM`, `$T2SPDLIM` | T1 속도 제한(30%), T2 모드 속도 제한 | 티칭 안전 속도 제한 |
| **로봇 실제 이동 여부** | #401 | `$MOR_GRP[1].$ROB_MOVE` | 로봇 1그룹 축이 실제로 이동 중이면 `1`, 정지 시 `0` | `IF ($MOR_GRP[1].$ROB_MOVE=1), DO[1]=(ON)` |
| **로봇 축 위치/정지** | #400, #401 | `$MOR_GRP[1].$CURRENT_ANG`, `$MOR_GRP[1].$IN_POSITION`, `$MOR.$SAFETY_STAT` | 현재 관절각, 위치 결정 완료, 안전 상태 비트 | 실시간 감시·인터록 |
| **일시정지 마지막 위치** | #50, #328 | `$AUTOPAUSPOS[1]`, `$LASTPAUSPOS[1]` | 자동/수동 일시정지 시점의 관절 위치 | 복귀·재개 위치 비교 |
| **백그라운드 로직** | #57, #372, #373, #625 | `$BACKGROUND`, `$MIX_BG[1..8]`, `$MIX_LOGIC`, `$SCAN_TIME` | BG 허용, BG 1~8번 슬롯 설정(`$PROG_NAME`/`$STATUS`/`$MODE`), 스캔주기(ms) | BG 로직 실행/상태 관리 |
| **고속/시스템 타이머** | #218, #687, #716 | `$FAST_CLOCK`, `$SYSTEM_TIME`, `$TIMER[1..20]` | 고속 클럭, 시스템 경과 시간, 프로그램 타이머 | 사이클 타임·감시 타이머 |
| **WAIT 타임아웃** | #818~#822 | `$WAITTMOUT`, `$WAITRELEASE`, `$WAIT_ACTIVE` | `WAIT` 타임아웃(3000=30초), 강제 해제, 대기중 상태 | 타임아웃 제어·상태 감시 |
| **상시/상태 DO 출력** | #14, #48, #84, #216, #664 | `$ALWAYSON_DO`, `$AUTOMODE_DO`, `$CHAINFAILDO`, `$E_STOP_DO`, `$SRVNORDY_DO` | 상시 ON, AUTO 모드, 안전체인 이상, 비상정지, 서보 미준비 DO 할당 | 제어반 램프/PLC 상태 출력 |
| **I/O 포트/UOP/원격** | #289, #298, #359, #584, #596 | `$IO_AUTO_UOP`, `$IO_UOP_CFG`, `$MAX_DIG_PRT`(512), `$REMOTE`, `$RMT_MASTER` | UOP 자동 할당, DI/DO 최대 포트 수, 원격/로컬 모드, 원격 마스터(0=UOP) | PLC 원격 운전 설정 |
| **RSR / PNS / STYLE** | #523~#529, #619~#621, #671~#675 | `$PNS_*`, `$RSR`, `$RSR_OPTION`, `$STYLE_NAME[1..32]` | PNS/RSR 프로그램 선택 및 스타일 테이블 | 자동 프로그램 기동 |
| **프레임 (UF / UT)** | #387~#390, #787 | `$MNUFRAME[1,1..9]`, `$MNUFRAMENUM[1]`, `$MNUTOOL[1,1..10]`, `$MNUTOOLNUM[1]`, `$USEUFRAME` | 유저/툴 프레임 좌표 및 현재 활성 번호 | 현재 활성 툴/좌표계 읽기·변경 |
| **원점 (Ref Position)** | #574~#583 | `$REFPOS1[1..64]` (`$ENABLED`, `$ATPERCH`, `$PERCHPOS`, `$PERCHTOL`, `$DOUT_INDX`) | 그룹 1 기준 위치 1~64번 설정 및 도달 상태(`@Pos`) | 원점 도달 판정·허용오차 |
| **간섭 영역 (Space)** | #431, #606~#618 | `$NUM_RSPACE`, `$RSPACE1[1..50]`, `$RSPACE_MODE` | 공간 간섭 방지(Space Check) 영역 좌표·입출력 | 설비/멀티로봇 간섭 방지 |
| **충돌 감지 (HSCD)** | #268~#271 | `$HSCDMNGRP`, `$HSCD_GROUP[1]` (`$COLL_GUARD`, `$COLL_SENS`) | 고감도 충돌 감지 ON/OFF 및 감도(%) | 구간별 충돌 감도 조정 |
| **페이로드 (Payload)** | #483~#504 | `$PLST_GRP1[1..10]`, `$PLST_PARNUM[1]`, `$PLST_OVLD` | 1~10번 페이로드 질량/무게중심/관성 및 활성 번호 | 워크 파지 전후 페이로드 전환 |
| **사용자 알람 (UALM)** | #358, #757, #758 | `$MAXUALRMNUM`, `$UALRM_MSG[1..10]`, `$UALRM_SEV[1..10]` | 사용자 알람 개수, 메시지(29자), 심각도 코드 | 커스텀 알람 메시지·등급 |
| **스텝/TP/편집 제어** | #666, #729, #730, #736, #379 | `$SSR.$SINGLESTEP`, `$TPOFF_LIM`, `$TPON_SVOFF`, `$TP_DEFPROG`, `$MNDSP_CMNT` | 스텝 모드 상태, TP OFF 제한, TP ON 서보차단, 기본 프로그램, 주석 표시 | 운전/화면 제어 |
| **마스터링 / KAREL / 매크로** | #357, #323, #350, #170 | `$MASTER_ENB`, `$KAREL_ENB`, `$MACROTABLE[1..150]`, `$DMR_GRP[1]` | 마스터링 메뉴 활성, KAREL 활성, 매크로 테이블, 엔코더 마스터 카운트 | 정비·캘리브레이션 |
| **안전 (DCS) / 파일 / 통신** | #140~#150, #157~#159, #251, #705 | `$DCS_*`, `$DCSS_*`, `$DEVICE`, `$DEV_PATH`, `$FTP_CTRL`, `$TCPIPCFG` | DCS 안전 검사, 기본 저장장치(`UT1:\4000CC\`), FTP, IP 설정 | 안전·백업·네트워크 |

---

## 3. 전체 시스템 변수 목록 (#1 ~ #834 완전 색인)

| 번호 | 변수명 | 타입 / 실기 현재값 | 의미 및 역할 |
| ---: | --- | --- | --- |
| 1 | `$AAVM_GRP` | `AAVM_GRP_T` | iRVision 자동 축/비전 마스터링(AAVM) 그룹별 설정 구조체 |
| 2 | `$AAVM_WRK` | `AAVM_WRK_T` | iRVision AAVM 내부 연산 및 작업용 데이터 구조체 |
| 3 | `$ABSPOS_GRP` | `ABSPOS_GRP_T` | 절대 위치(Absolute Position) 그룹별 설정 및 상태 데이터 |
| 4 | `$ACC_MAXLMT` | `100.` | 가감속 배율(ACC) 최대 허용 한계값 (%) |
| 5 | `$ACC_MINLMT` | `0` | 가감속 배율(ACC) 최소 허용 한계값 (%) |
| 6 | `$ACC_PRE_EXE` | `0` | 선행 실행(Look-ahead) 가감속 제어 모드 설정 |
| 7 | `$AC_UPDATE` | `*uninit*` | 자동 캘리브레이션/보정 업데이트 상태 플래그 |
| 8 | `$AIMAGE_BACK` | `0` | 이미지 백그라운드 처리 관련 설정값 |
| 9 | `$AIOCNV_NUM` | `80` | 아날로그 I/O 변환 테이블($AIO_CNV) 항목 개수 |
| 10 | `$AIOCNV_USE` | `0` | 아날로그 I/O 스케일링 변환 기능 사용 여부 |
| 11 | `$AIO_CNV` | `[80] of AIO_CNV_T` | 아날로그 I/O 값 변환/스케일링 설정 배열 |
| 12 | `$ALMDG` | `ALMDG_T` | 알람 진단(Alarm Diagnosis) 기능 설정 구조체 |
| 13 | `$ALM_IF` | `ALM_IF_T` | 알람 인터페이스(외부 알람 코드 출력 등) 설정 구조체 |
| 14 | `$ALWAYSON_DO` | `0` | 항상 ON 상태를 유지할 디지털 출력(DO) 번호 |
| 15 | `$ANGTOL` | `[9] of REAL` | 각 축별 각도 허용 오차(Angle Tolerance) 배열 |
| 16 | `$APPINFO` | `APPINFO_T` | 설치된 애플리케이션 소프트웨어 정보 구조체 |
| 17 | `$APPLICATION` | `[10] of STRING[21]` | 설치된 애플리케이션 이름 목록 배열 |
| 18 | `$AP_ACTIVE` | `6` | 현재 활성화된 애플리케이션 프로세스(AP) 비트마스크/번호 |
| 19 | `$AP_AUTOMODE` | `FALSE` | 애플리케이션 자동 운전 모드 활성화 여부 |
| 20 | `$AP_CHGAPONL` | `TRUE` | 프로그램 실행 중(온라인) 애플리케이션 전환 허용 여부 |
| 21 | `$AP_COUPLED` | `[8] of APCOUPLED_T` | 다중 애플리케이션 연동(Coupled) 설정 배열 |
| 22 | `$AP_CUREQ` | `[32] of APCUREQ_T` | 애플리케이션별 현재 사용 장비(CurEq) 상태 배열 |
| 23 | `$AP_CURTOOL` | `2` | 애플리케이션에서 현재 선택된 툴/건 번호 |
| 24 | `$AP_DO_CLEAN` | `FALSE` | 애플리케이션 클리닝/퍼지 동작 실행 플래그 |
| 25 | `$AP_DO_CLENM` | `[30] of BOOLEAN` | 프로세스별 클리닝 실행 마스크 배열 |
| 26 | `$AP_DSPDRYRN` | `FALSE` | 드라이 런(Dry Run) 상태 표시 활성화 여부 |
| 27 | `$AP_HIDE` | `[64] of BOOLEAN` | 애플리케이션 화면 및 항목 숨김 여부 배열 |
| 28 | `$AP_MAXAPP` | `1` | 지원하는 최대 애플리케이션 개수 |
| 29 | `$AP_MAXAX` | `536870912` | 애플리케이션 최대 축 할당 비트마스크 |
| 30 | `$AP_MIR` | `0` | 애플리케이션 미러 시프트/반전 설정값 |
| 31 | `$AP_PLUGGED` | `6` | 연결(Plugged)된 애플리케이션 프로세스 비트마스크 |
| 32 | `$AP_PRC_DSBM` | `[8] of INTEGER` | 애플리케이션 프로세스 비활성화 마스크 배열 |
| 33 | `$AP_PROC_DSB` | `FALSE` | 애플리케이션 프로세스 실행 비활성화 여부 |
| 34 | `$AP_SEGF_CHK` | `FALSE` | 세그먼트 오류(Fault) 체크 활성화 여부 |
| 35 | `$AP_SEG_CHKM` | `[30] of BOOLEAN` | 세그먼트 체크 마스크 배열 |
| 36 | `$AP_SELAP` | `[64] of BOOLEAN` | 현재 선택된 애플리케이션 여부 배열 |
| 37 | `$AP_TOTALAX` | `16777216` | 애플리케이션에 할당된 전체 축 비트마스크 |
| 38 | `$AP_USENUM` | `[32] of BYTE` | 애플리케이션 프로세스 사용 번호 배열 |
| 39 | `$ARGDISPMMCK` | `3.000` | 프로그램 인자(Argument) 표시 확인용 임계값 |
| 40 | `$ARGDISPMODE` | `1` | TP 명령어 인자(Argument) 표시 모드 설정 |
| 41 | `$ARG_STRING` | `[10] of ARG_STR_T` | 프로그램 인자용 문자열 테이블 배열 |
| 42 | `$ARG_WORD` | `[5] of STRING[9]` | 프로그램 인자 키워드 문자열 배열 |
| 43 | `$ASBN_CONFIG` | `ASBN_CFG_T` | Auto Singularity / ASBN 기능 설정 구조체 |
| 44 | `$ATCELLSETUP` | `AT_CELLSETUP` | 자동 셀 셋업(Auto Cell Setup) 설정 구조체 |
| 45 | `$AUTOBACKUP` | `AUTOBACKUP_T` | 자동 백업(Auto Backup) 주기 및 경로 설정 구조체 |
| 46 | `$AUTOINIT` | `2` | 자동 초기화(Auto Init) 모드 설정값 |
| 47 | `$AUTOMESSAGE` | `2` | 자동 운전 시 메시지 표시 모드 설정값 |
| 48 | `$AUTOMODE_DO` | `TRUE` | 자동 모드(AUTO) 상태 DO 출력 사용 여부 |
| 49 | `$AUTOMODE_OV` | `TRUE` | 자동 모드 전환 시 오버라이드 자동 설정/복원 여부 |
| 50 | `$AUTOPAUSPOS` | `[8] of JOINTPOS9` | 자동 일시정지 시 기록되는 그룹별 관절 위치 배열 |
| 51 | `$AUTOPPOSTSK` | `[8] of INTEGER` | 자동 일시정지 위치 감시 태스크 ID 배열 |
| 52 | `$AUTOUPDTMOD` | `1` | 소프트웨어/데이터 자동 업데이트 모드 설정 |
| 53 | `$AUTOUPDT_ST` | `0` | 자동 업데이트 진행 상태 값 |
| 54 | `$AUXWZD_ENB` | `0` | 보조 축 설정 마법사(Aux Wizard) 활성화 여부 |
| 55 | `$AUXWZD_STAT` | `0` | 보조 축 설정 마법사 현재 상태 |
| 56 | `$AXSCRDCFG` | `[3] of AXSCRDCFG_T` | 보조 축 좌표계 설정 배열 |
| 57 | `$BACKGROUND` | `TRUE` | 백그라운드 로직/태스크 실행 허용 여부 |
| 58 | `$BACKUP_NAME` | `'BACKUP'` | 기본 백업 디렉터리/파일 이름 |
| 59 | `$BACK_EDIT` | `[10] of BACK_EDIT_T` | 백그라운드 에디트(Background Edit) 세션 정보 배열 |
| 60 | `$BCK_NO_DEL` | `TRUE` | 백업 수행 시 기존 파일 삭제 방지 여부 |
| 61 | `$BGE_UNUSEND` | `TRUE` | 백그라운드 에디트 종료 시 미사용 항목 처리 옵션 |
| 62 | `$BIGALLOW` | `[64] of BIGALLOW_T` | 확장/대용량 허용 옵션 설정 테이블 |
| 63 | `$BIN_CFG` | `BIN_CFG_T` | 바이너리 파일 입출력 설정 구조체 |
| 64 | `$BLAL_OUT` | `BLAL_OUT_T` | 배터리 저전압 알람(BLAL) 출력 설정 구조체 |
| 65 | `$BLT` | `0` | 블로우 타임 또는 내부 모션/라인 추적 설정값 |
| 66 | `$BWD_ABORT` | `FALSE` | 역방향 실행(BWD) 중 알람 발생 시 중단 여부 |
| 67 | `$BWD_EX_CFG` | `BWD_EX_CFG_T` | 확장 역방향 실행(Backward Execution) 설정 구조체 |
| 68 | `$BWD_EX_WRK` | `BWD_EX_WRK_T` | 확장 역방향 실행 내부 작업 데이터 구조체 |
| 69 | `$BWD_ITR_RTN` | `1` | 역방향 실행 시 인터럽트/서브루틴 복귀 방식 |
| 70 | `$BWD_NONSTOP` | `0` | 역방향 실행 시 각 티칭점 정지 없이 연속 실행 여부 |
| 71 | `$CCLINKRD` | `[2] of CCLINKRD_T` | CC-Link 원격 디바이스/리던던시 상태 배열 |
| 72 | `$CCLINKRDCFG` | `CCLINKRDCF_T` | CC-Link 리던던시/원격 통신 설정 구조체 |
| 73 | `$CCLINKRDDG` | `[2] of CCLINKRDDG_T` | CC-Link 진단(Diagnostics) 데이터 배열 |
| 74 | `$CCLINKRDNUM` | `2` | 구성된 CC-Link 보드/채널 수 |
| 75 | `$CELL_FLOOR` | `Recorded` | 셀 셋업 바닥면(Floor) 정의 기록 상태 |
| 76 | `$CELL_GRP` | `CELL_GRP_T` | 셀 셋업(Cell Setup) 그룹별 데이터 구조체 |
| 77 | `$CELL_OPTION` | `TRUE` | 셀 셋업 기능 옵션 활성화 여부 |
| 78 | `$CELL_SETUP` | `CELLSET_T` | 셀 셋업 및 인터페이스 전체 설정 구조체 |
| 79 | `$CE_OPTION` | `1` | CE 안전 규격 옵션 활성화 설정값 |
| 80 | `$CE_RIA_ID` | `13` | CE/RIA 안전 규격 식별 ID |
| 81 | `$CFCFG` | `CFCFG_T` | 연속/접촉 제어(CF) 기능 설정 구조체 |
| 82 | `$CF_LIM_GRP` | `CF_LIMGRP_T` | CF 기능 그룹별 한계값 설정 구조체 |
| 83 | `$CF_PARAMGP` | `CF_PARAMGP_T` | CF 기능 그룹별 파라미터 구조체 |
| 84 | `$CHAINFAILDO` | `0` | 안전 체인(Safety Chain) 이상 발생 시 출력할 DO 번호 |
| 85 | `$CHECKCONFIG` | `FALSE` | 모션 실행 전 형상(Config) 일치 여부 검사 활성화 |
| 86 | `$CHG_PRI` | `[20] of CHG_PRI_T` | 태스크 우선순위 변경 테이블 배열 |
| 87 | `$CHKPAUSPOS` | `[8] of CHKPOS_T` | 일시정지 후 재개 시 위치 이탈 검사 설정 배열 |
| 88 | `$CHK_ABORTAL` | `FALSE` | 프로그램 중단(Abort) 시 알람 체크 여부 |
| 89 | `$CLMLIO` | `[8] of CLMLIO_T` | 셀/클램프 모니터링 I/O 설정 배열 |
| 90 | `$CMD_INFO` | `CMD_INFO_T` | 현재 실행 중인 명령(Command) 정보 구조체 |
| 91 | `$COCFG` | `COCFG_T` | 협동/조정(Coordinated/CO) 제어 설정 구조체 |
| 92 | `$COLLECT_CFG` | `COLLECT_T` | 데이터 수집(Data Collection) 설정 구조체 |
| 93 | `$COLLECT_ENB` | `1` | 데이터 수집 기능 활성화 여부 |
| 94 | `$CONDET_CFG` | `CONDET_CFG_T` | 조건/접촉 감지(Condition Detect) 설정 구조체 |
| 95 | `$CONDET_GRP` | `CONDET_GRP_T` | 조건/접촉 감지 그룹별 설정 구조체 |
| 96 | `$CONDET_IO` | `CONDET_IO_T` | 조건/접촉 감지 입출력 신호 할당 구조체 |
| 97 | `$CONDET_TRGP` | `CONDET_TRGP_` | 조건/접촉 감지 트리거 그룹 설정 |
| 98 | `$CONDET_TRIG` | `CONDET_TRIG_` | 조건/접촉 감지 트리거 조건 설정 |
| 99 | `$CO_MORGRP` | `CO_MORGRP_T` | CO 제어 모션 모니터 그룹 데이터 구조체 |
| 100 | `$CO_PARAMGRP` | `CO_PARAMGP_T` | CO 제어 그룹별 파라미터 구조체 |
| 101 | `$CPCFG` | `CPCFG_T` | 연속 경로(Continuous Path) 모션 제어 설정 구조체 |
| 102 | `$CPDBG` | `CPDBG_T` | 연속 경로(CP) 모션 디버그 정보 구조체 |
| 103 | `$CP_MCRGRP` | `CP_MCRGRP_T` | CP 모션 매크로/제어 그룹 데이터 구조체 |
| 104 | `$CP_MORGRP` | `CP_MORGRP_T` | CP 모션 모니터 그룹 데이터 구조체 |
| 105 | `$CP_PARAMGRP` | `CP_PARAMGP_T` | CP 모션 그룹별 파라미터 구조체 |
| 106 | `$CP_T1_GRP` | `CP_T1_GRP_T` | T1 모드에서의 CP 모션 그룹별 설정 구조체 |
| 107 | `$CP_T1_MODE` | `CP_T1_MODE_T` | T1 모드에서의 CP 동작 모드 설정 구조체 |
| 108 | `$CRCFG` | `CRCFG_T` | 협동 로봇(CR) 또는 크립 기능 설정 구조체 |
| 109 | `$CRT_DEFPROG` | `*uninit*` | 티치 펜던트(CRT) 기본 선택 프로그램명 |
| 110 | `$CRT_INUSER` | `FALSE` | 티치 펜던트 사용자 화면/커스텀 메뉴 사용 상태 |
| 111 | `$CRT_KEY_TBL` | `[256] of BYTE` | 티치 펜던트 키 코드 매핑 테이블 |
| 112 | `$CRT_LCKUSER` | `FALSE` | 티치 펜던트 사용자 입력 잠금 여부 |
| 113 | `$CRT_USESTAT` | `FALSE` | 티치 펜던트 화면 상태 플래그 |
| 114 | `$CR_AUTO_DO` | `0` | 협동 로봇 AUTO 모드 상태 출력 DO 번호 |
| 115 | `$CR_INDT_ENB` | `TRUE` | 협동/상태 표시(Indicator) 기능 활성화 여부 |
| 116 | `$CR_T1_DO` | `0` | 협동 로봇 T1 모드 상태 출력 DO 번호 |
| 117 | `$CR_T2_DO` | `0` | 협동 로봇 T2 모드 상태 출력 DO 번호 |
| 118 | `$CSTOP` | `TRUE` | 사이클 스톱(CSTOP) 입력 신호 기능 활성화 여부 |
| 119 | `$CTRL_DELETE` | `1` | 컨트롤러 파일 삭제 허용/동작 모드 설정 |
| 120 | `$CT_SCREEN` | `'kcsc'` | 현재 활성화된 티치 펜던트 화면 식별 코드 |
| 121 | `$CUSTOMMENU` | `[31] of CUSTOMMENU_T` | 사용자 정의 메뉴(Custom Menu) 항목 설정 배열 |
| 122 | `$CUST_MANUAL` | `TRUE` | 사용자 정의 매뉴얼/가이드 화면 활성화 여부 |
| 123 | `$DAQ_GFD_USE` | `0` | 데이터 수집(DAQ) GFD 기능 사용 여부 |
| 124 | `$DBCONDTRIG` | `0` | 데이터 버퍼링 조건 트리거 활성화 설정 |
| 125 | `$DBG_ERRLOG` | `DBG_ERRLOG_T` | 디버그 에러 로그 기록 설정 구조체 |
| 126 | `$DBNUMLIM` | `10` | 데이터 버퍼/디버그 기록 최대 개수 제한 |
| 127 | `$DBPXWORK` | `[30] of DBPXWORK_T` | 디버그/데이터 버퍼 작업용 배열 |
| 128 | `$DBTB_CTRL` | `DBTB_CTRL_T` | 트레이스백/데이터 버퍼 제어 구조체 |
| 129 | `$DBWORK` | `[13] of DBWORK_T` | 데이터 버퍼 내부 작업 상태 배열 |
| 130 | `$DB_AWAYTRIG` | `.080` | 이탈(Away) 감지 트리거 임계값 |
| 131 | `$DB_AWAY_ALM` | `FALSE` | 이탈 감지 시 알람 발생 여부 |
| 132 | `$DB_CONDTYP` | `1` | 데이터 버퍼/감지 조건 유형 설정 |
| 133 | `$DB_DBG` | `[2] of DB_DBG_T` | 데이터 버퍼 디버그 정보 배열 |
| 134 | `$DB_MINDIST` | `5.000` | 최소 감지 거리 임계값 (mm) |
| 135 | `$DB_MONTIME` | `700` | 모니터링 지속 시간 설정값 (ms) |
| 136 | `$DB_MONTYP` | `1` | 모니터링 방식 유형 설정 |
| 137 | `$DB_MOTNEND` | `TRUE` | 모션 종료 시 데이터 버퍼링/감지 종료 여부 |
| 138 | `$DB_RECORD` | `[13] of DB_RECORD_T` | 데이터 버퍼 기록 데이터 배열 |
| 139 | `$DB_TOLERENC` | `.050` | 위치/모션 허용 오차(Tolerance) 설정값 |
| 140 | `$DCSS_CNSTCY` | `[16] of DCSS_CNSTCY_` | DCS Safe(이중 안전 검사) 일관성 검사 데이터 배열 |
| 141 | `$DCSS_DEVICE` | `[16] of DCSS_DEVICE_` | DCS Safe 입출력 장치 설정 및 상태 배열 |
| 142 | `$DCSS_HNDGD` | `DCSS_HNDGD_T` | DCS 핸드 가이딩(Hand Guidance) 안전 설정 구조체 |
| 143 | `$DCSS_LS` | `[8] of DCSS_LS_T` | DCS 리미트 스위치/안전 영역 상태 배열 |
| 144 | `$DCSS_PARAM` | `DCSS_PARAM_T` | DCS 세이프티 일반 파라미터 설정 |
| 145 | `$DCSS_SLAVE` | `DCSS_SLAVE_T` | DCS 세이프티 슬레이브(Safety I/O) 통신 설정 |
| 146 | `$DCS_CFG` | `DCS_CFG_T` | DCS(Dual Check Safety) 기본 구성 설정 |
| 147 | `$DCS_CRC_OUT` | `DCS_CRC_OUT` | DCS 파라미터 CRC 출력 및 검증 데이터 |
| 148 | `$DCS_NOCODE` | `DCS_NOCODE_T` | DCS 서명/코드 적용 제외 항목 설정 |
| 149 | `$DCS_SGN` | `DCS_SGN_T` | DCS 파라미터 체크섬(서명) 정보 |
| 150 | `$DCS_VERSION` | `'V4.5.17'` | DCS 소프트웨어 모듈 버전 문자열 |
| 151 | `$DEFLOGIC` | `[3] of DEFLOGIC_T` | 기본(디폴트) 로직 설정 배열 |
| 152 | `$DEFPROG_ENB` | `TRUE` | 기본 프로그램 자동 선택/로드 기능 활성화 여부 |
| 153 | `$DEFPULSE` | `4` | 기본 펄스 출력 시간(펄스 폭) 설정 |
| 154 | `$DEF_ACCLIM` | `100` | 기본 가속도 제한(%) 설정 |
| 155 | `$DEF_WRSTJNT` | `*uninit*` | 기본 손목 조인트(Wrist Joint) 보간 모드 설정 |
| 156 | `$DEMO_INIT` | `DEMO_INIT_T` | 데모 모드 초기화 설정 |
| 157 | `$DEVICE` | `'UT1:'` | 현재 선택된 기본 파일 입출력 장치 |
| 158 | `$DEV_INDEX` | `46` | 장치 목록 중 현재 선택된 파일 장치 인덱스 |
| 159 | `$DEV_PATH` | `'\4000CC\'` | 현재 설정된 기본 파일 디렉터리 경로 |
| 160 | `$DFMTNO_NO` | `3` | 데이터 포맷/표시 번호 관련 설정 |
| 161 | `$DHCP_CLNTID` | `[2] of STRING[17]` | 이더넷 포트별 DHCP 클라이언트 ID 문자열 배열 |
| 162 | `$DHCP_CTRL` | `[2] of DHCP_CTRL_T` | 이더넷 포트별 DHCP 클라이언트 제어 설정 |
| 163 | `$DHCP_INT` | `[2] of DHCP_INT_T` | 이더넷 포트별 DHCP 내부 상태 데이터 |
| 164 | `$DIAG_GRP` | `DIAG_GRP_T` | 모션 및 서보 진단 그룹별 설정 |
| 165 | `$DICT_CONFIG` | `DICT_CFG_T` | 티치 펜던트 다국어 사전(Dictionary) 설정 |
| 166 | `$DISTBF_DATA` | `992931272` | 디스턴스 비포(DB) 내부 데이터 |
| 167 | `$DISTBF_TTS` | `1` | 디스턴스 비포(DB) 시간/트리거 스케일 설정 |
| 168 | `$DISTBF_VER` | `3` | 디스턴스 비포(DB) 기능 버전 |
| 169 | `$DMAURST` | `FALSE` | 데드맨 스위치 해제 시 알람 자동 리셋 여부 |
| 170 | `$DMR_GRP` | `DMR_GRP_T` | 마스터링 및 모션 리커버리 관련 그룹 설정 |
| 171 | `$DMSW_CFG` | `DMSW_CFG_T` | 데드맨 스위치(Deadman Switch) 입력 구성 설정 |
| 172 | `$DNSS_CFG` | `DNSS_CFG_T` | DeviceNet 세이프티(Safety) 통신 설정 |
| 173 | `$DOCVIEWER` | `DOCVIEWER_T` | 티치 펜던트 문서 뷰어(Doc Viewer) 설정 |
| 174 | `$DRC_CFG` | `DRC_CFG_T` | 원격 제어(DRC) 관련 구성 설정 |
| 175 | `$DRYRUN` | `DRYRUN_T` | 드라이런(Dry Run) 실행 모드 제어 설정 |
| 176 | `$DRYRUN_PORT` | `[20] of DRYRUN_PORT_` | 드라이런 시 시뮬레이션할 I/O 포트 설정 배열 |
| 177 | `$DRYRUN_SUB` | `[5] of STRING[13]` | 드라이런 시 제외/대체할 서브프로그램 목록 |
| 178 | `$DSBL_FAULT` | `DSBL_FAULT_T` | 서보 및 시스템 폴트 비활성화(마스크) 설정 |
| 179 | `$DSBL_GPMSK` | `0` | 그룹별 기능/모션 비활성화 마스크 |
| 180 | `$DTDIAG` | `DTREC_T` | 데이터 수집/진단 트레이스(DT) 설정 |
| 181 | `$DTRECP` | `DTREC_T` | 데이터 레코더(Data Trace) 파라미터 설정 |
| 182 | `$DUMP_OPTION` | `0` | 시스템/에러 덤프 파일 생성 옵션 |
| 183 | `$DUTR_CFG` | `4` | 듀티(Duty) 감시 및 계산 구성 설정 |
| 184 | `$DUTR_CPMES` | `0` | 듀티 계산 보정 및 측정 파라미터 |
| 185 | `$DUTY_TEMP` | `25.000` | 듀티 추정 계산용 기준 온도 (°C) |
| 186 | `$DUTY_UNIT` | `0` | 듀티 표시 및 계산 단위 설정 |
| 187 | `$DYN_BRK` | `DYN_BRK_T` | 다이나믹 브레이크(Dynamic Brake) 동작 설정 |
| 188 | `$EDITOR_OPTN` | `0` | TP 프로그램 에디터 동작 옵션 |
| 189 | `$EDIT_RECENT` | `[20] of EDT_RECENT_T` | 최근 편집한 프로그램 이력 목록 |
| 190 | `$EMGDI_STAT` | `27050027` | 비상정지(E-Stop) 관련 디지털 입력 상태 비트 |
| 191 | `$ENC_INFO` | `[10] of ENC_INFO_T` | 엔코더(Serial Pulsecoder) 정보 배열 |
| 192 | `$ENC_STAT` | `[32] of ENC_STAT_T` | 축별 엔코더 통신/하드웨어 상태 배열 |
| 193 | `$ENETMODE` | `[3] of ENETMODE_T` | 이더넷 포트별 통신 속도 및 이중화(Duplex) 모드 설정 |
| 194 | `$EOATCFG` | `EOATCFG_T` | 엔드오브암 툴링(EOAT) 구성 설정 |
| 195 | `$EOATDATA` | `[8] of EOATDATA_T` | EOAT 데이터 배열 |
| 196 | `$ERPOST_LOG` | `ERPOST_LOG_T` | 에러 발생 시 로그 기록(Post) 설정 |
| 197 | `$ERROR_PROG` | `*uninit*` | 에러 발생 시 자동 실행할 프로그램 이름 |
| 198 | `$ERROR_TABLE` | `[20] of INTEGER` | 사용자 정의 에러 처리 테이블 |
| 199 | `$ERRSEV_NUM` | `20` | 등록된 에러 심각도(Severity) 항목 수 |
| 200 | `$ERSEVERITY` | `1179648` | 기본 에러 심각도(Severity) 비트마스크 값 |
| 201 | `$ER_AUTO_ENB` | `FALSE` | 자동(AUTO) 모드 에러 처리 기능 활성화 여부 |
| 202 | `$ER_NOAUTO` | `ER_NOAUTO_T` | 자동 모드 에러 처리 제외 설정 |
| 203 | `$ER_NOFLTR` | `FALSE` | 에러 로그 필터링 비활성화 여부 |
| 204 | `$ER_NOHIS` | `0` | 알람 이력(History) 기록 제외 플래그/코드 |
| 205 | `$ER_NO_ALM` | `ER_NOALM_T` | 알람 표시 억제(No Alarm) 에러 설정 |
| 206 | `$ER_SEV_NOAU` | `[5] of BOOLEAN` | 심각도별 자동 모드 복구/처리 제외 플래그 배열 |
| 207 | `$ETCP_VER` | `*uninit*` | 이더넷/TCP 옵션 버전 정보 |
| 208 | `$ETH_FLTR` | `[6] of INTEGER` | 이더넷 패킷/프로토콜 필터 설정 배열 |
| 209 | `$EXTLOG_REQ` | `0` | 확장 로그(Extended Log) 기록 요청 플래그 |
| 210 | `$EXTLOG_SIZ` | `0` | 확장 로그 버퍼 크기 설정 |
| 211 | `$EXTSTKSIZ` | `500` | 외부/KAREL 태스크 확장 스택 크기 |
| 212 | `$EXTTOL` | `10.000` | 외부 보정/추적 허용 오차 설정 |
| 213 | `$EXT_BWD_SEL` | `FALSE` | 외부 입력(DI)을 통한 역방향(BWD) 실행 선택 활성화 |
| 214 | `$EXT_DI_BWD` | `EXT_SET_T` | 외부 역방향(BWD) 실행용 DI 할당 설정 |
| 215 | `$EXT_DI_STEP` | `EXT_SET_T` | 외부 스텝(STEP) 모드 제어용 DI 할당 설정 |
| 216 | `$E_STOP_DO` | `0` | 비상정지(E-Stop) 상태 출력용 DO 번호 |
| 217 | `$FACTORY_TUN` | `0` | 공장 튜닝(Factory Tuning) 모드 플래그 |
| 218 | `$FAST_CLOCK` | `178043323` | 고속 시스템 타이머 카운터 값 |
| 219 | `$FDR_GRP` | `FDR_GRP_T` | 그룹별 고속/동적 릴리스(FDR) 설정 |
| 220 | `$FEATURE` | `FEATURE_T` | 시스템 설치 옵션 및 기능 활성화 상태 정보 |
| 221 | `$FEAT_ADD` | `[256] of STRING[9]` | 추가 기능(Feature) 코드 문자열 목록 |
| 222 | `$FEAT_DEMO` | `FEATURE_T` | 데모(평가판) 기능 활성화 상태 정보 |
| 223 | `$FEAT_DEMOIN` | `1` | 데모 기능 인덱스/상태 값 |
| 224 | `$FEAT_INDEX` | `142` | 기능 목록의 현재 인덱스/개수 |
| 225 | `$FILECOMP` | `FILECOMP_T` | 파일 비교(Compare) 유틸리티 설정 |
| 226 | `$FILECONFIG` | `FILECONFIG_T` | 파일 시스템 일반 구성 설정 |
| 227 | `$FILESETUP` | `FILE_SETUP_T` | 자동 백업/파일 셋업(Setup) 구성 |
| 228 | `$FILESETUP2` | `FILE_SETUP2` | 파일 셋업(Setup) 추가 구성 |
| 229 | `$FILE_AP2BCK` | `[20] of FILE_BACK_T` | 애플리케이션 2차 백업 대상 파일 목록 |
| 230 | `$FILE_APPBCK` | `[50] of FILE_BACK_T` | 애플리케이션 백업 대상 파일 목록 |
| 231 | `$FILE_BASEPT` | `0` | 파일 백업/복원 기준 포인트 설정 |
| 232 | `$FILE_DGBCK` | `[60] of FILE_BACK_T` | 진단(Diagnostic) 백업 대상 파일 목록 |
| 233 | `$FILE_ERRBCK` | `[20] of FILE_BACK_T` | 에러 로그/덤프 백업 대상 파일 목록 |
| 234 | `$FILE_FRSPRT` | `FALSE` | 파일 강제 보호(Force Protect) 활성화 여부 |
| 235 | `$FILE_MAXSEC` | `-128` | 파일 접근/보안 최대 제한 설정 |
| 236 | `$FILE_SYSBCK` | `[100] of FILE_BACK_T` | 시스템 백업 대상 파일 목록 |
| 237 | `$FILE_VISBCK` | `[10] of FILE_BACK_T` | iRVision 비전 백업 대상 파일 목록 |
| 238 | `$FLUI_CONFIG` | `FLUI_CFG_T` | FLUI 인터페이스 구성 설정 |
| 239 | `$FLUI_DATA` | `FLUI_DATA_T` | FLUI 데이터 구조체 |
| 240 | `$FLUI_RESULT` | `[128] of FLUI_RES_T` | FLUI 실행 결과 배열 |
| 241 | `$FMR2_GRP` | `FMR2_GRP_T` | 그룹별 FMR2 모션 설정 |
| 242 | `$FMR_CFG` | `FMR_CFG_T` | FMR 기능 구성 설정 |
| 243 | `$FMS_GRP` | `FMS_GRP_T` | 그룹별 모션 감시(FMS) 설정 |
| 244 | `$FNO` | `'YH54000'` | 로봇 F-번호(제조 시리얼 식별 번호) |
| 245 | `$FRM_CHKTYP` | `-1` | 좌표계(Frame) 체크 방식 설정 |
| 246 | `$FROMCHK_MIN` | `600` | FROM(Flash ROM) 무결성 검사 최소 주기 (분) |
| 247 | `$FSAC_DEF_LV` | `-1` | 파일 시스템 접근 제어(FSAC) 기본 권한 레벨 |
| 248 | `$FSAC_ENABLE` | `0` | 파일 시스템 접근 제어(FSAC) 기능 활성화 여부 |
| 249 | `$FSAC_LIST` | `[20] of FSAC_LST_T` | FSAC 장치/경로별 접근 권한 목록 |
| 250 | `$FSSB_CFG` | `FSSB_CFG_T` | FSSB(시리얼 서보 버스) 광통신 구성 설정 |
| 251 | `$FTP_CTRL` | `FTP_CTRL_T` | FTP 클라이언트/서버 통신 제어 설정 |
| 252 | `$FTP_DEF_OW` | `FALSE` | FTP 전송 시 기존 파일 기본 덮어쓰기 여부 |
| 253 | `$FTP_DIRCOMP` | `FALSE` | FTP 디렉터리 비교 기능 활성화 여부 |
| 254 | `$GENOV_ENB` | `TRUE` | 일반 속도 오버라이드(General Override) 활성화 여부 |
| 255 | `$GLOFATT` | `[16] of GLOFATT_T` | 글로벌 오프셋(Global Offset) 속성 배열 |
| 256 | `$GLOFSET` | `GLOFSET_T` | 글로벌 오프셋 설정 데이터 |
| 257 | `$GRAVC_GRP` | `GRAVC_GRP_T` | 그룹별 중력 보상(Gravity Compensation) 설정 |
| 258 | `$GROUP` | `UPR_T` | 기본 모션 그룹 및 프레임/툴 정보 |
| 259 | `$GRSMT_GRP` | `GRSMT_GRP_T` | 그룹별 스무딩/중력 보정 관련 설정 |
| 260 | `$HOSTC_CFG` | `[8] of HOST_CFG_T` | 이더넷 호스트 클라이언트(Client) 연결 설정 배열 |
| 261 | `$HOSTENT` | `[24] of HOSTENT_T` | 호스트 테이블(IP 및 호스트명 매핑) 엔트리 배열 |
| 262 | `$HOSTNAME` | `'ROBOT'` | 로봇 제어기의 네트워크 호스트 이름 |
| 263 | `$HOSTS_CFG` | `[8] of HOST_CFG_T` | 이더넷 호스트 서버(Server) 연결 설정 배열 |
| 264 | `$HOST_ERR` | `ERR_MASK_T` | 호스트 통신 에러 마스크 설정 |
| 265 | `$HOST_PDUSIZ` | `574` | 호스트 통신 PDU 최대 패킷 크기 (바이트) |
| 266 | `$HOST_POLL` | `HOST_POLL_T` | 호스트 통신 폴링(Polling) 주기 및 설정 |
| 267 | `$HOST_SHARED` | `[20] of HOSTENT_T` | 공유 호스트 테이블 엔트리 배열 |
| 268 | `$HSCDMNGRP` | `HSCD_MNG_T` | 고감도 충돌 감지(HSCD) 관리 설정 |
| 269 | `$HSCD_GROUP` | `HSCD_GRP_T` | 그룹별 고감도 충돌 감지(HSCD) 감도 및 제어 설정 |
| 270 | `$HSCD_QUPD` | `TRUE` | 충돌 감지(HSCD) 빠른 업데이트 활성화 여부 |
| 271 | `$HSCD_UPDTYP` | `4` | 충돌 감지(HSCD) 파라미터 업데이트 유형 |
| 272 | `$HTTP_AUTH` | `[8] of HTTP_AUTH_T` | 내장 웹 서버(HTTP) 사용자 인증 설정 배열 |
| 273 | `$HTTP_CTRL` | `HTTP_T` | 내장 웹 서버(HTTP) 제어 및 포트 설정 |
| 274 | `$HWR_CONFIG` | `HWR_CONFIG_T` | 하드웨어 구성(Hardware Config) 정보 |
| 275 | `$IDL_CPU_PCT` | `65.158` | 현재 CPU 유휴율(Idle %) |
| 276 | `$IDL_MIN_PCT` | `.420` | 관측된 최소 CPU 유휴율 (%) |
| 277 | `$IGNR_IOERR` | `0` | I/O 통신 에러 무시 여부 설정 |
| 278 | `$IMSAVE_DONE` | `TRUE` | 이미지 백업(Image Save) 완료 상태 플래그 |
| 279 | `$INPT_SIM_DO` | `0` | 시뮬레이션된 입력(Simulate) 상태 알림용 DO 번호 |
| 280 | `$INSTAL_SCRN` | `0` | 설치/초기 설정 화면 표시 제어 |
| 281 | `$INTPMODNTOL` | `0` | 보간기(Interpolator) 모드 허용 오차 설정 |
| 282 | `$INTP_PRTY` | `0` | 보간 태스크(Interpolator) 실행 우선순위 |
| 283 | `$INVISTP_ENB` | `0` | 비가시 스텝(Invisible Step) 실행 허용 여부 |
| 284 | `$IOLNK` | `[16] of IOLNK_T` | FANUC I/O Link 슬롯/채널 구성 배열 |
| 285 | `$IOMASTER` | `TRUE` | 제어기의 I/O 마스터(Master) 기능 활성화 여부 |
| 286 | `$IOSLAVE` | `IOSLAVE_T` | I/O 슬레이브(Slave) 통신 설정 |
| 287 | `$IOSRAMCACHE` | `TRUE` | I/O SRAM 캐시 사용 활성화 여부 |
| 288 | `$IO_AUTO_CFG` | `TRUE` | 부팅 시 I/O 자동 구성(Auto Config) 활성화 여부 |
| 289 | `$IO_AUTO_UOP` | `TRUE` | UOP(외부 제어) 신호 자동 할당 활성화 여부 |
| 290 | `$IO_CMT_OPT` | `0` | I/O 코멘트 표시 및 저장 옵션 |
| 291 | `$IO_CYCLE` | `FALSE` | I/O 사이클릭 업데이트 제어 플래그 |
| 292 | `$IO_DEF_ASG` | `[10] of IO_DEF_ASG_T` | 기본(Default) I/O 할당 테이블 배열 |
| 293 | `$IO_DEF_NUM` | `10` | 기본 I/O 할당 테이블 항목 수 |
| 294 | `$IO_ENB_INFO` | `TRUE` | I/O 활성화 상태 정보 표시 여부 |
| 295 | `$IO_IPCHE` | `TRUE` | I/O 인터프로세서 캐시(IPC Cache) 사용 여부 |
| 296 | `$IO_RTRY_CNT` | `0` | I/O 통신 에러 시 재시도 횟수 |
| 297 | `$IO_SCRN_UPD` | `32` | I/O 모니터 화면 갱신 주기/옵션 |
| 298 | `$IO_UOP_CFG` | `IO_UOP_CFG_T` | UOP(User Operator Panel) 입출력 상세 설정 |
| 299 | `$IPL_SCRN` | `[30] of STRING[128]` | 부팅(IPL) 진행 화면 로그 문자열 버퍼 |
| 300 | `$IPL_TIMER` | `0` | 부팅(IPL) 경과 시간 타이머 |
| 301 | `$IRCA_ACC` | `[3] of ITEM_ACC_T` | iRCA 진단/분석 누적 데이터 항목 배열 |
| 302 | `$IRCA_BUF001` | `[61] of ITEM_BUFF_EL` | iRCA(로봇 상태 분석) 데이터 버퍼 1 |
| 303 | `$IRCA_BUF002` | `[61] of ITEM_BUFF_EL` | iRCA 데이터 버퍼 2 |
| 304 | `$IRCA_BUF003` | `[61] of ITEM_BUFF_EL` | iRCA 데이터 버퍼 3 |
| 305 | `$IRCA_CFG` | `IRCA_CNF_T` | iRCA 진단 및 모니터링 기능 구성 설정 |
| 306 | `$IRCA_HIS001` | `[7] of HIST_DAY_T` | iRCA 일별 이력 데이터 1 |
| 307 | `$IRCA_HIS002` | `[7] of HIST_DAY_T` | iRCA 일별 이력 데이터 2 |
| 308 | `$IRCA_HIS003` | `[7] of HIST_DAY_T` | iRCA 일별 이력 데이터 3 |
| 309 | `$IRCA_I_CFG` | `[3] of ITEM_NAME_T` | iRCA 모니터링 항목 이름 설정 배열 |
| 310 | `$IRPROG_CFG` | `IRPROG_CFG_T` | iRProgrammer(웹 기반 티칭) 구성 설정 |
| 311 | `$ISDT_ISOLC` | `[4] of INTEGER` | 서보/드라이브 격리(Isolation) 제어 설정 배열 |
| 312 | `$J23_DSP_ENB` | `*uninit*` | J2/J3 관련 표시 기능 활성화 여부 |
| 313 | `$JCR` | `JCR_T` | 조그(Jog) 제어 일반 설정 |
| 314 | `$JCR_GRP` | `JCR_GRP_T` | 그룹별 조그(Jog) 제어 설정 |
| 315 | `$JINC` | `JINC_T` | 인크리멘탈 조그(Incremental Jog) 이동량 설정 |
| 316 | `$JOBPROC_ENB` | `0` | 백그라운드 잡(Job) 프로세싱 활성화 여부 |
| 317 | `$JOG_GROUP` | `UJR_GRP_T` | 사용자 조그(User Jog) 그룹별 설정 |
| 318 | `$JOG_IN_AUTO` | `0` | 자동(AUTO) 모드 중 조그 동작 허용 여부 |
| 319 | `$JPOSREC_ENB` | `0` | 조인트 위치(JPOS) 기록 기능 활성화 여부 |
| 320 | `$KANJI_MASK` | `0` | 2바이트 문자(한자 등) 입력/표시 마스크 |
| 321 | `$KARELMON` | `KARELMON_T` | KAREL 프로그램 모니터/디버거 설정 |
| 322 | `$KAREL_CFG` | `KAREL_CFG_T` | KAREL 런타임 환경 구성 설정 |
| 323 | `$KAREL_ENB` | `0` | KAREL 기능 및 프로그램 실행 활성화 (1=활성) |
| 324 | `$KCL_LIN_NUM` | `TRUE` | KCL 명령 출력 시 줄 번호 표시 여부 |
| 325 | `$KCL_RPCOUT` | `*uninit*` | KCL 원격 프로시저 호출(RPC) 출력 장치 설정 |
| 326 | `$KEYLOGGING` | `2` | 티치 펜던트 키 입력 로깅 레벨 설정 |
| 327 | `$LANGUAGE` | `'DEFAULT'` | 티치 펜던트 표시 언어 설정 |
| 328 | `$LASTPAUSPOS` | `[8] of JOINTPOS9` | 프로그램 일시정지(Pause) 시 마지막 조인트 위치 배열 |
| 329 | `$LDAPCFG` | `LDAPCFG_T` | LDAP 사용자 인증 연동 설정 |
| 330 | `$LGCFG` | `LGCFG_T` | 시스템 로그(Log) 일반 구성 설정 |
| 331 | `$LN_DISP` | `LN_DISP_T` | TP 프로그램 에디터 라인 표시 형식 설정 |
| 332 | `$LOAD_DEVICE` | `'UD1:'` | 프로그램 및 파일 로드용 기본 장치 |
| 333 | `$LOCTOL` | `10.000` | 위치 도달 판정 허용 오차 (Location Tolerance) |
| 334 | `$LOGBOOK` | `LOGBOOK_T` | 시스템 로그북(Logbook) 기록 설정 |
| 335 | `$LOG_BUFF` | `[16] of LOG_BUFF_T` | 시스템 로그 버퍼 배열 |
| 336 | `$LOG_DCS` | `LOG_DCS_T` | DCS 이벤트 로그 설정 |
| 337 | `$LOG_DIO` | `[20] of LOG_DIO_T` | 디지털 I/O 상태 변화 로깅 설정 배열 |
| 338 | `$LOG_ER_ITM` | `[100] of INTEGER` | 로깅할 특정 에러 코드 목록 배열 |
| 339 | `$LOG_ER_SEV` | `6` | 로깅할 에러의 최소 심각도(Severity) 레벨 |
| 340 | `$LOG_ER_TYP` | `[20] of INTEGER` | 로깅할 에러 유형(Type) 필터 배열 |
| 341 | `$LOG_REC_RST` | `TRUE` | 리셋(Reset) 시 로그 기록 활성화 여부 |
| 342 | `$LOG_SCRN_FL` | `[20] of LOG_SCRN_FL_` | 화면별 로그 필터 설정 배열 |
| 343 | `$LOG_TPKEY` | `[4] of INTEGER` | TP 키 로깅 필터/설정 배열 |
| 344 | `$LONGNAM_ENB` | `TRUE` | 긴 파일/프로그램 이름(8자 초과) 지원 활성화 여부 |
| 345 | `$LUPS_ACRT` | `0` | 위치 업데이트/정확도 관련 설정 |
| 346 | `$LUPS_DIGIT` | `3` | 위치 표시 소수점 자릿수 설정 |
| 347 | `$LU_LOADPROG` | `'T_NOVICE'` | 사용자 레벨/초기 로드 프로그램 이름 |
| 348 | `$MACROLDUIMT` | `FALSE` | 매크로 로드 시 사용자 인터페이스(UIMT) 제한 여부 |
| 349 | `$MACROMAXDRI` | `10` | 매크로 명령 실행 최대 깊이/중첩 제한 |
| 350 | `$MACROTABLE` | `[150] of MN_MCR_TAB>` | 등록된 매크로 테이블(TP/KAREL 매핑 목록) |
| 351 | `$MACRO_MAXNU` | `150` | 매크로 테이블 최대 등록 가능 개수 |
| 352 | `$MACRSOPENBL` | `MN_MCR_SOP_T` | SOP(표준 조작반) 버튼 매크로 실행 활성화 설정 |
| 353 | `$MACRSPDIMSK` | `0` | 매크로 실행 중 속도/동작 마스킹 설정 |
| 354 | `$MACRSPSUMSK` | `0` | 매크로 실행 중 일시정지/상태 마스킹 설정 |
| 355 | `$MACRTPDSBEX` | `FALSE` | TP 비활성화 상태에서 매크로 실행 허용 여부 |
| 356 | `$MACRUOPENBL` | `MN_MCR_UOP_T` | UOP(외부 제어 신호) 매크로 실행 활성화 설정 |
| 357 | `$MASTER_ENB` | `1` | 마스터링/캘리브레이션(Master/Cal) 기능 활성화 (1=활성) |
| 358 | `$MAXUALRMNUM` | `10` | 사용자 알람(UALM) 최대 등록 개수 설정 |
| 359 | `$MAX_DIG_PRT` | `512` | 디지털 I/O(DI/DO) 최대 포트 수 설정 |
| 360 | `$MCR` | `MCR_T` | 모션 제어(Motion Control) 공통 상태 및 플래그 |
| 361 | `$MCR_GRP` | `MCR_GRP_T` | 그룹별 모션 제어 상태 및 설정 |
| 362 | `$MCSP` | `MCSP_T` | 모션 제어 스플라인/속도 프로파일(MCSP) 공통 설정 |
| 363 | `$MCSP_GRP` | `[8] of MCSP_GRP_T` | 모션 그룹별 MCSP 설정 배열 |
| 364 | `$MD_LDXDISAB` | `*uninit*` | MD: 장치 LDX 파일 로드 비활성화 설정 |
| 365 | `$MEMO` | `MEMO_MEMO_T` | 메모리/프로그램 관리(MEMO) 내부 설정 |
| 366 | `$MEMO_APNAME` | `[10] of STRING[13]` | 메모리/어플리케이션 프로그램 이름 배열 |
| 367 | `$MFRQ_CFG` | `MFRQ_CFG_T` | 다중 주파수/진동 억제(MFRQ) 구성 설정 |
| 368 | `$MFRQ_GRP` | `MFRQ_GRP_T` | 그룹별 모션 주파수 제어 설정 구조체 |
| 369 | `$MISC` | `MISC_GRP_T` | 기타 시스템 그룹 설정 구조체 |
| 370 | `$MISC_MSTR` | `MISC_MSTR_T` | 기타 마스터링(원점 복귀) 관련 설정 구조체 |
| 371 | `$MISC_SCD` | `[10] of MISC_SCD_T` | 기타 스케줄 설정 배열 |
| 372 | `$MIX_BG` | `[8] of MIX_BG_T` | 백그라운드 혼합 로직(Mixed Logic) 설정 배열 |
| 373 | `$MIX_LOGIC` | `MIX_LOGIC_T` | 혼합 로직(Mixed Logic) 실행 상태 및 설정 구조체 |
| 374 | `$MIX_MKR` | `[8] of MIX_MKR_T` | 혼합 로직 마커(Marker) 설정 배열 |
| 375 | `$MKCFG` | `MKCFG_T` | 마커(Marker) 기능 설정 구조체 |
| 376 | `$MLTARM_CFG` | `MLTARM_CFG_T` | 멀티암(Multi-Arm) 협조 및 구성 설정 구조체 |
| 377 | `$MMETPU` | `0` | 다중 모션 ETPU 설정 플래그 |
| 378 | `$MNDSP_ADCOL` | `0` | TP 편집 화면 추가 열 표시 설정 |
| 379 | `$MNDSP_CMNT` | `1` | TP 프로그램 편집 시 I/O·레지스터 주석 표시 여부 |
| 380 | `$MNDSP_FNCMN` | `0` | TP 기능(Function) 명령 주석 표시 설정 |
| 381 | `$MNDSP_FSTLI` | `1` | TP 프로그램 편집 화면 첫 줄 표시 설정 |
| 382 | `$MNDSP_MST` | `MNDSP_MST_T` | TP 화면 표시 마스터 설정 구조체 |
| 383 | `$MNDSP_POSCF` | `1` | TP 위치 데이터 구성(Configuration) 표시 여부 |
| 384 | `$MNDSP_PRPMT` | `1` | TP 안내 프롬프트 메시지 표시 설정 |
| 385 | `$MNDSP_PSTOL` | `[8] of MNDSPPSTL_T` | 그룹별 TP 위치 툴/좌표계 표시 설정 배열 |
| 386 | `$MNSING_CHK` | `FALSE` | 수동/실행 시 특이점(Singularity) 체크 활성화 여부 |
| 387 | `$MNUFRAME` | `[1,9] of POSITION` | 유저 프레임(User Frame) 좌표 데이터 배열 ([그룹, 프레임]) |
| 388 | `$MNUFRAMENUM` | `BYTE` | 현재 선택된 활성 유저 프레임 번호 |
| 389 | `$MNUTOOL` | `[1,10] of POSITION` | 툴 프레임(Tool Frame) 좌표 데이터 배열 ([그룹, 툴]) |
| 390 | `$MNUTOOLNUM` | `BYTE` | 현재 선택된 활성 툴 프레임 번호 |
| 391 | `$MODAQ_CFG` | `MODAQ_CFG_T` | MODAQ(모션 데이터 수집) 설정 구조체 |
| 392 | `$MODAQ_DEV` | `'MC:'` | MODAQ 데이터 저장 장치 경로 |
| 393 | `$MODAQ_HSIZE` | `200` | MODAQ 히스토리 버퍼 크기 |
| 394 | `$MODAQ_TASK` | `'123456789 12345678>'` | MODAQ 모니터링 대상 태스크 이름 문자열 |
| 395 | `$MODAQ_TRIG` | `FX_TRIGGER_T` | MODAQ 데이터 수집 트리거 조건 구조체 |
| 396 | `$MODAQ_TYPE` | `512` | MODAQ 데이터 수집 유형 코드 |
| 397 | `$MODEM_INF` | `[6] of MODEM_INF_T` | 모뎀 인터페이스 설정 배열 |
| 398 | `$MONITOR_MSG` | `[32] of STRING[9]` | 모니터 메시지 문자열 배열 |
| 399 | `$MOPTIMIZ` | `MOPTIMIZ_T` | 모션 최적화(Motion Optimization) 설정 구조체 |
| 400 | `$MOR` | `MOR_T` | 실시간 모션 출력/상태 시스템 구조체 |
| 401 | `$MOR_GRP` | `MOR_GRP_T` | 그룹별 실시간 모션 상태 구조체 |
| 402 | `$MOR_GRP_SV` | `MOR_GRP_SV_T` | 그룹별 서보 모션 실시간 상태 구조체 |
| 403 | `$MOTASK_DATA` | `0` | 모션 태스크 데이터 플래그/값 |
| 404 | `$MOTION_DBG` | `MOTION_DBG_T` | 모션 디버그 설정 구조체 |
| 405 | `$MPL_NAME` | `'Default Personality>'` | 모션 퍼스낼리티(Personality) 이름 문자열 |
| 406 | `$MRMK_ENONLY` | `FALSE` | MRMK(메모리 마크) 활성화 전용 플래그 |
| 407 | `$MRR2_GRP` | `MRR2_GRP_T` | 그룹별 확장 로봇 기구/파라미터(MRR2) 구조체 |
| 408 | `$MRR_GRP` | `MRR_GRP_T` | 그룹별 로봇 기구/모션 파라미터(MRR) 구조체 |
| 409 | `$MR_HIST` | `[10] of MR_HIST_T` | 모션/로봇 히스토리 로그 배열 |
| 410 | `$MSCFMAP` | `[8] of INTEGER` | 그룹별 안전 구성 매핑 배열 |
| 411 | `$MSKCONREL` | `1` | 모션 안전 키/컨택트 릴리즈 마스킹 설정 |
| 412 | `$MSKEXCFENB` | `0` | 외부 축/기능 마스킹 활성화 여부 |
| 413 | `$MSKEXCFFNC` | `1` | 외부 축/기능 마스킹 기능 코드 |
| 414 | `$MSKJOGOVLIM` | `100` | 마스킹 상태에서의 조그(Jog) 속도 오버라이드 상한(%) |
| 415 | `$MSKKEY` | `2` | 티치 펜던트 키/모드 스위치 마스킹 상태 |
| 416 | `$MSKKEY_PANL` | `2` | 오퍼레이터 패널 키/스위치 마스킹 상태 |
| 417 | `$MSKRUNOVLIM` | `4` | 마스킹 상태에서의 실행(Run) 속도 오버라이드 상한 |
| 418 | `$MSKSFSPDTYP` | `0` | 안전 속도 제한(Safe Speed) 유형 마스킹 설정 |
| 419 | `$MSKSIGN` | `1` | 안전 마스킹 신호 상태 |
| 420 | `$MSKT1MOTLIM` | `30` | T1 모드 모션 속도/오버라이드 제한값(%) |
| 421 | `$MSK_CE_GRP` | `[8] of MSK_CE_GRP_T` | 그룹별 안전 마스킹 CE 설정 배열 |
| 422 | `$MSQZ_EDIT` | `0` | MSQZ 편집 옵션 설정 |
| 423 | `$MTCOM_CFG` | `[8] of MTCOM_CFG_T` | 그룹별 멀티태스킹/모션 통신 설정 배열 |
| 424 | `$MT_ARC_ENB` | `TRUE` | 멀티태스킹 아크 용접 기능 활성화 여부 |
| 425 | `$MT_MN_MODE` | `0` | 멀티태스킹 수동 모드 설정 |
| 426 | `$MT_SPL_ENB` | `FALSE` | 멀티태스킹 스플라인/스핀들 기능 활성화 여부 |
| 427 | `$MUAP_CPLENB` | `FALSE` | MUAP(다중 유닛) 커플링 활성화 여부 |
| 428 | `$NOCHECK` | `[16] of STRING[17]` | 프로그램 검증/구문 체크 제외 항목 목록 |
| 429 | `$NO_WAIT_LN` | `30` | 대기 명령 없이 연속 스캔하는 최대 라인 수 |
| 430 | `$NULL_CYCLE` | `-677091402` | 제어기 유휴(Idle/Null) 사이클 카운터 |
| 431 | `$NUM_RSPACE` | `[8] of INTEGER` | 그룹별 간섭 영역(Space Check) 개수 |
| 432 | `$ODRDSP_ENB` | `0` | 오더(Order) 표시 활성화 여부 |
| 433 | `$OFFSET_CART` | `FALSE` | 직교 좌표(Cartesian) 오프셋 모드 설정 |
| 434 | `$OFFSET_DIS` | `FALSE` | 오프셋(OFFSET) 명령 비활성화 여부 |
| 435 | `$OFS_AT_MARK` | `0` | 마크(Mark) 위치에서의 오프셋 적용 설정 |
| 436 | `$ON_PATH` | `ON_PATH_T` | 경로상(On Path) 판정 및 제어 구조체 |
| 437 | `$OPEN_FILES` | `10` | 동시에 열 수 있는 최대 파일 수 |
| 438 | `$OPTION_IO` | `3` | 옵션 I/O 설정 값 |
| 439 | `$OPTM_PRG` | `'***************>'` | 최적화기(Optimizer) 프로그램 문자열(마스킹됨) |
| 440 | `$OPT_STATE` | `OPTSTATE_T` | 시스템 옵션 상태 구조체 |
| 441 | `$OPWORK` | `OPWORK_T` | 작업 상태(Operation Work) 구조체 |
| 442 | `$ORG_DSBL` | `[30] of BYTE` | 원점(Origin) 비활성화 바이트 배열 |
| 443 | `$ORIENTTOL` | `10.000` | 자세(Orientation) 허용 오차(도) |
| 444 | `$OUT_SIM_DO` | `0` | 시뮬레이션된 DO 출력 상태 설정 |
| 445 | `$OVRDSLCT` | `OVRDSLCT_T` | 외부 신호 기반 속도 오버라이드 선택 설정 구조체 |
| 446 | `$OVRD_PEXE` | `FALSE` | 프로그램 실행 중 오버라이드 제어 플래그 |
| 447 | `$OVRD_RATE` | `5` | TP 오버라이드 키 증감 단위(%) |
| 448 | `$OVRD_SETUP` | `OVRD_SETUP_T` | 오버라이드 초기 설정 구조체 |
| 449 | `$PADJ_SCHNUM` | `10` | 위치 보정(Position Adjust) 스케줄 번호 |
| 450 | `$PALCFG` | `PLCFG_T` | 팔레타이징(Palletizing) 설정 구조체 |
| 451 | `$PAL_POS_CHK` | `FALSE` | 팔레타이징 위치 체크 활성화 여부 |
| 452 | `$PARAM2_GRP` | `MRR2_GRP_T` | 그룹 2 확장 로봇 파라미터 구조체 |
| 453 | `$PARAM_GROUP` | `MRR_GRP_T` | 그룹 1 로봇 기구/동역학 파라미터 구조체 |
| 454 | `$PARAM_MENU` | `[21] of STRING[21]` | 시스템 파라미터 메뉴 항목 이름 배열 |
| 455 | `$PASSNAME` | `[10] of PASSNAME_T` | 패스워드 보호 레벨별 사용자 이름 배열 |
| 456 | `$PASSSUPER` | `PASSNAME_T` | 슈퍼바이저(최고 관리자) 패스워드 이름 구조체 |
| 457 | `$PASSWORD` | `PASSWORD_T` | 시스템 패스워드 보호 설정 구조체 |
| 458 | `$PAUSE_PROG` | `*uninit*` | 일시정지(Pause) 시 실행할 프로그램 이름 |
| 459 | `$PCCRT` | `0` | PC CRT(원격 터미널) 연결 활성화 플래그 |
| 460 | `$PCCRT_HOST` | `'PCCRT'` | PC CRT 호스트 이름 |
| 461 | `$PCM_DATA` | `PCM_DATA_T` | PCM 데이터 구조체 |
| 462 | `$PCTP` | `0` | PC TP(PC 기반 티치 펜던트) 연결 활성화 플래그 |
| 463 | `$PCTP_HOST` | `'PCTP'` | PC TP 호스트 이름 |
| 464 | `$PC_TIMEOUT` | `25` | PC 인터페이스 통신 타임아웃 시간 |
| 465 | `$PGDEBUG` | `0` | 프로그램 디버그 모드 플래그 |
| 466 | `$PGINP_FLMSK` | `0` | 프로그램 입력 필터 마스크 |
| 467 | `$PGINP_FLTR` | `0` | 프로그램 입력 필터 설정 |
| 468 | `$PGINP_PGATR` | `[5] of INTEGER` | 프로그램 입력 속성 배열 |
| 469 | `$PGINP_PGCHK` | `0` | 프로그램 입력 체크 플래그 |
| 470 | `$PGINP_TYPE` | `[30] of STRING[21]` | 프로그램 입력 유형 문자열 배열 |
| 471 | `$PGINP_WORD` | `[10] of STRING[9]` | 프로그램 입력 키워드 문자열 배열 |
| 472 | `$PGLOG` | `100` | 프로그램 실행 로그 버퍼 크기 |
| 473 | `$PGTRACECTL` | `[4] of TRACECTL_T` | 프로그램 트레이스(Trace) 제어 설정 배열 |
| 474 | `$PGTRACEDT` | `[4,200] of TRACEDT_T` | 프로그램 트레이스 기록 데이터 배열 |
| 475 | `$PGTRACELEN` | `200` | 프로그램 트레이스 기록 최대 길이 |
| 476 | `$PGTRACE_UP` | `TRACEUP_T` | 프로그램 트레이스 업로드 설정 구조체 |
| 477 | `$PG_CFG` | `PG_CFG_T` | 프로그램 실행/해석(PG) 일반 설정 구조체 |
| 478 | `$PG_DEFSPD` | `PG_DEFSPD_T` | 프로그램 기본 속도 설정 구조체 |
| 479 | `$PG_MAX_SPED` | `[8] of PGMAXSPD_T` | 그룹별 프로그램 최대 속도 설정 배열 |
| 480 | `$PING_CTRL` | `PING_T` | 네트워크 Ping 제어 구조체 |
| 481 | `$PIPE_CONFIG` | `PIPE_CFG_T` | 파이프/통신 채널 설정 구조체 |
| 482 | `$PLCL_GRP` | `PLCL_GRP_T` | 페이로드 계산/충돌(PLCL) 그룹 설정 구조체 |
| 483 | `$PLID_CFG` | `PLID_CFG_T` | 페이로드 자동 식별(Payload ID) 기능 설정 구조체 |
| 484 | `$PLID_CLLB` | `PLID_CLLB_T` | 페이로드 식별 캘리브레이션 데이터 구조체 |
| 485 | `$PLID_GRP` | `PLID_GRP_T` | 그룹별 페이로드 자동 식별 실행/결과 구조체 |
| 486 | `$PLID_KNOW_M` | `FALSE` | 페이로드 식별 시 질량(Mass) 기지 여부 플래그 |
| 487 | `$PLID_SV` | `PLID_SV_T` | 페이로드 식별 서보 데이터 구조체 |
| 488 | `$PLIM_GRP` | `PLIM_GRP_T` | 그룹별 페이로드 관성/질량 제한(PLIM) 설정 구조체 |
| 489 | `$PLMR_GRP` | `PLMR_GRP_T` | 그룹별 페이로드 모션 파라미터(PLMR) 설정 구조체 |
| 490 | `$PLOADBANFWD` | `FALSE` | 페이로드 설정 관련 전진 금지/경고 플래그 |
| 491 | `$PLST_GRP1` | `[10] of PLST_GRP_T` | 그룹 1 페이로드 스케줄([1]~[10]) 데이터 배열 |
| 492 | `$PLST_GRP2` | `PLST_GRP_T` | 그룹 2 페이로드 스케줄 데이터 |
| 493 | `$PLST_GRP3` | `PLST_GRP_T` | 그룹 3 페이로드 스케줄 데이터 |
| 494 | `$PLST_GRP4` | `PLST_GRP_T` | 그룹 4 페이로드 스케줄 데이터 |
| 495 | `$PLST_GRP5` | `PLST_GRP_T` | 그룹 5 페이로드 스케줄 데이터 |
| 496 | `$PLST_GRP6` | `PLST_GRP_T` | 그룹 6 페이로드 스케줄 데이터 |
| 497 | `$PLST_GRP7` | `PLST_GRP_T` | 그룹 7 페이로드 스케줄 데이터 |
| 498 | `$PLST_GRP8` | `PLST_GRP_T` | 그룹 8 페이로드 스케줄 데이터 |
| 499 | `$PLST_GRPMAD` | `1` | 페이로드 스케줄 지원 그룹 수/매핑 설정 |
| 500 | `$PLST_OVLD` | `[8] of BOOLEAN` | 그룹별 페이로드 과부하(Overload) 상태 플래그 |
| 501 | `$PLST_PARNUM` | `[8] of INTEGER` | 그룹별 현재 적용 중인 페이로드 번호 |
| 502 | `$PLST_SCHMAD` | `10` | 페이로드 스케줄 최대 항목 수 설정 |
| 503 | `$PLST_SCHNUM` | `10` | 페이로드 스케줄 총 개수 |
| 504 | `$PLST_UPDNUM` | `[8] of INTEGER` | 그룹별 업데이트된 페이로드 스케줄 번호 |
| 505 | `$PLS_CMP_LIM` | `1` | 펄스(Pulse) 비교 오차 허용 한계 |
| 506 | `$PLS_ER_CHK` | `0` | 펄스 코더 오차 체크 활성화 설정 |
| 507 | `$PLS_ER_LIM` | `1` | 펄스 코더 오차 허용 한계 |
| 508 | `$PLS_ER_RST` | `FALSE` | 펄스 코더 오차 리셋 플래그 |
| 509 | `$PL_MOD` | `FALSE` | 페이로드 모드 활성화 플래그 |
| 510 | `$PL_MOD_ST` | `TRUE` | 페이로드 모드 상태 플래그 |
| 511 | `$PL_RES_G1` | `[10] of PL_RES_G_T` | 그룹 1 페이로드 예약/리셋 데이터 배열 |
| 512 | `$PL_RES_G2` | `PL_RES_G_T` | 그룹 2 페이로드 예약/리셋 데이터 |
| 513 | `$PL_RES_G3` | `PL_RES_G_T` | 그룹 3 페이로드 예약/리셋 데이터 |
| 514 | `$PL_RES_G4` | `PL_RES_G_T` | 그룹 4 페이로드 예약/리셋 데이터 |
| 515 | `$PL_RES_G5` | `PL_RES_G_T` | 그룹 5 페이로드 예약/리셋 데이터 |
| 516 | `$PL_RES_G6` | `PL_RES_G_T` | 그룹 6 페이로드 예약/리셋 데이터 |
| 517 | `$PL_RES_G7` | `PL_RES_G_T` | 그룹 7 페이로드 예약/리셋 데이터 |
| 518 | `$PL_RES_G8` | `PL_RES_G_T` | 그룹 8 페이로드 예약/리셋 데이터 |
| 519 | `$PL_THR_INRT` | `100` | 페이로드 관성(Inertia) 임계치(%) |
| 520 | `$PL_THR_MASS` | `90` | 페이로드 질량(Mass) 임계치(%) |
| 521 | `$PL_THR_MMNT` | `90` | 페이로드 모멘트(Moment) 임계치(%) |
| 522 | `$PMON_QUEUE` | `PMON_QUE_T` | 프로세스/태스크 모니터 큐 구조체 |
| 523 | `$PNS_CUR_LIN` | `3` | PNS(프로그램 번호 선택) 현재 라인 번호 |
| 524 | `$PNS_END_CUR` | `FALSE` | PNS 현재 프로그램 종료 플래그 |
| 525 | `$PNS_END_EXE` | `FALSE` | PNS 실행 종료 플래그 |
| 526 | `$PNS_NUMBER` | `1` | 현재 선택된 PNS 번호 |
| 527 | `$PNS_OPTION` | `1` | PNS 옵션 설정 값 |
| 528 | `$PNS_PROGRAM` | `'PNS'` | PNS 프로그램 이름 접두어 문자열 |
| 529 | `$PNS_TASK_ID` | `1` | PNS 실행 태스크 ID |
| 530 | `$POCFG` | `POCFG_T` | 위치 출력(Position Output) 설정 구조체 |
| 531 | `$PODATA_GRP` | `PODATA_T` | 그룹별 위치 출력 데이터 구조체 |
| 532 | `$POINFO_GRP` | `POINFO_T` | 그룹별 위치 출력 정보 구조체 |
| 533 | `$POIO_GRP` | `POIO_T` | 그룹별 위치 출력 I/O 설정 구조체 |
| 534 | `$POS_EDIT` | `POS_EDIT_T` | 위치 데이터 편집 설정 구조체 |
| 535 | `$PPP_LIST` | `[6] of PPPCFG_LST_T` | PPP 통신 프로토콜 설정 목록 배열 |
| 536 | `$PRGADJ` | `PRGADJ_T` | 프로그램 위치 조정(Program Adjust) 설정 구조체 |
| 537 | `$PRGADJ_SCH` | `[10] of PRGADJ_SCH_T` | 프로그램 위치 조정 스케줄([1]~[10]) 배열 |
| 538 | `$PRGNS_CFG` | `PRGNS_CFG_T` | 예지 보전/진단(Prognostics) 설정 구조체 |
| 539 | `$PRGNS_GRP` | `PRGNS_GRP_T` | 그룹별 예지 보전/진단 데이터 구조체 |
| 540 | `$PRGNS_PREF` | `PRGNS_PREF_T` | 예지 보전/진단 환경설정 구조체 |
| 541 | `$PRIORITY` | `128` | 기본 프로그램/태스크 실행 우선순위 |
| 542 | `$PRODUCT_ID` | `'YH54000'` | 제어기/로봇 제품 ID 문자열 |
| 543 | `$PROGGRP_TGL` | `0` | 프로그램 그룹 전환(Toggle) 설정 |
| 544 | `$PROHIBIT_DO` | `FALSE` | DO 출력 금지(Prohibit) 플래그 |
| 545 | `$PROTOENT` | `[4] of PROTOENT_T` | 네트워크 프로토콜 엔트리 배열 |
| 546 | `$PROXY_CFG` | `PROXY_CFG_T` | 네트워크 프록시(Proxy) 설정 구조체 |
| 547 | `$PRO_CFG` | `PF_CFG_T` | 프로파일러/프로세스(PF) 설정 구조체 |
| 548 | `$PRO_ENHANCE` | `PF_ENHANCE_T` | 프로파일러/프로세스 확장 설정 구조체 |
| 549 | `$PRO_PREF` | `PF_PREF_T` | 프로파일러/프로세스 환경설정 구조체 |
| 550 | `$PRPORT_NUM` | `4` | 프린터/직렬 포트 번호 |
| 551 | `$PR_CARTREP` | `TRUE` | 위치 레지스터(PR) 직교 좌표(Cartesian) 표현 기본 여부 |
| 552 | `$PSKSTAT` | `0` | 프로그램 스택 상태(Stack Status) |
| 553 | `$PSLGSET` | `PSLGSET_T` | 포지션 로거(Position Logger) 설정 구조체 |
| 554 | `$PSLGTEMP` | `PSLGTEMP_T` | 포지션 로거 임시 데이터 구조체 |
| 555 | `$PSLGVERSION` | `'disabled'` | 포지션 로거 버전 또는 비활성 상태 문자열 |
| 556 | `$PSSAVE` | `PSSAVE_T` | 전원 차단 시 데이터 저장(Power Save) 설정 구조체 |
| 557 | `$PSSAVE_GRP` | `[8] of PSSAVE_GRP_T` | 그룹별 전원 차단 데이터 저장 설정 배열 |
| 558 | `$PURGE_ENBL` | `TRUE` | 메모리/로그 퍼지(Purge) 허용 여부 |
| 559 | `$PWF_IO` | `4` | 전원 이상(Power Fail) I/O 설정 번호 |
| 560 | `$PWRUP_DELAY` | `PWRUP_DLY_T` | 전원 인가 후 지연(Power-up Delay) 설정 구조체 |
| 561 | `$PWR_NORMAL` | `*uninit*` | 정상 전원 복구 시 실행할 프로그램/상태 |
| 562 | `$PWR_SEMI` | `*uninit*` | 준정상 전원 복구 시 실행할 프로그램/상태 |
| 563 | `$PWR_UP_RTN` | `[30] of STRING[37]` | 전원 인가 시 자동 실행(Power-up Routine) 프로그램 목록 |
| 564 | `$QSKIP_GRP` | `[8] of QSKIP_GRP_T` | 그룹별 퀵 스킵(Quick Skip) 기능 설정 배열 |
| 565 | `$RBTIF` | `0` | 로봇 인터페이스(Robot Interface) 설정 값 |
| 566 | `$RCMCFG` | `RCMCFG_T` | 원격 커맨드 매니저(RCM) 설정 구조체 |
| 567 | `$RCMCFG_PA` | `RCMCFG_PA_T` | RCM PA 확장 설정 구조체 |
| 568 | `$RCVTMOUT` | `3000` | 통신 수신 타임아웃(ms) |
| 569 | `$RDCR_GRP` | `RDCR_GRP_T` | 그룹별 감속기(Reducer) 수명/상태 진단 설정 구조체 |
| 570 | `$RDIO_TYPE` | `[8] of INTEGER` | 그룹별 로봇 I/O(RDI/RDO) 유형 배열 |
| 571 | `$RDM_CFG` | `RDM_CFG_T` | 리모트 디바이스 매니저(RDM) 설정 구조체 |
| 572 | `$REDPROT_CFG` | `REDPROT_CFG_` | 감속기 보호(Reducer Protection) 설정 구조체 |
| 573 | `$REDPROT_GRP` | `[8] of REDPROT_GRP_` | 그룹별 감속기 보호 설정 배열 |
| 574 | `$REFPOS1` | `[64] of REFPOS11_T` | 그룹 1 기준 위치(Reference Position) 설정 배열 (1~64) |
| 575 | `$REFPOS2` | `[64] of REFPOS21_T` | 그룹 2 기준 위치(Reference Position) 설정 배열 (1~64) |
| 576 | `$REFPOS3` | `[64] of REFPOS31_T` | 그룹 3 기준 위치(Reference Position) 설정 배열 (1~64) |
| 577 | `$REFPOS4` | `[64] of REFPOS41_T` | 그룹 4 기준 위치(Reference Position) 설정 배열 (1~64) |
| 578 | `$REFPOS5` | `[64] of REFPOS51_T` | 그룹 5 기준 위치(Reference Position) 설정 배열 (1~64) |
| 579 | `$REFPOS6` | `[64] of REFPOS61_T` | 그룹 6 기준 위치(Reference Position) 설정 배열 (1~64) |
| 580 | `$REFPOS7` | `[64] of REFPOS71_T` | 그룹 7 기준 위치(Reference Position) 설정 배열 (1~64) |
| 581 | `$REFPOS8` | `[64] of REFPOS81_T` | 그룹 8 기준 위치(Reference Position) 설정 배열 (1~64) |
| 582 | `$REFPOSMASK` | `[8] of REFPSMSK_T` | 그룹별 기준 위치 판정 마스크(Mask) 설정 배열 |
| 583 | `$REFPOSMAXNO` | `[8] of INTEGER` | 그룹별 기준 위치 최대 등록 개수 |
| 584 | `$REMOTE` | `0` | 원격 제어(Remote) 모드 설정 (0: 로컬, 1: 원격) |
| 585 | `$REMOTE_CFG` | `REMOTE_CFG_T` | 원격 제어(Remote Control) 설정 구조체 |
| 586 | `$REPL_RANGE` | `0` | 범위 교체(Replace Range) 설정 |
| 587 | `$REPOWER` | `REPOWER_T` | 전원 재인가(Hot Start) 복구 설정 구조체 |
| 588 | `$RESM_DRYPRG` | `*uninit*` | 드라이 런(Dry Run) 프로그램 재개 설정 |
| 589 | `$RESTART` | `RESTART_T` | 프로그램 재시작(Restart) 설정 구조체 |
| 590 | `$RESUME_PROG` | `*uninit*` | 프로그램 재개(Resume) 대상 프로그램 이름 |
| 591 | `$RE_EXEC_ENB` | `FALSE` | 재실행(Re-execution) 허용 여부 플래그 |
| 592 | `$RGSPD_PREXE` | `FALSE` | 속도 레지스터(R) 사전 실행(Pre-execution) 활성화 여부 |
| 593 | `$RGTDB_PREXE` | `FALSE` | 데이터/프레임 레지스터 사전 실행 활성화 여부 |
| 594 | `$RGTRM_PREXE` | `FALSE` | 모션 종료 조건 레지스터 사전 실행 활성화 여부 |
| 595 | `$RI_AIRPURGE` | `[8] of BOOLEAN` | 로봇 인터페이스(RI) 에어 퍼지 출력 활성화 여부 |
| 596 | `$RMT_MASTER` | `0` | 원격 제어 마스터 장치 지정(0: UOP, 1: CRT/KB 등) |
| 597 | `$ROBOT_ISOLC` | `[4] of INTEGER` | 로봇 아이솔레이션(격리/분리) 제어 설정 배열 |
| 598 | `$ROBOT_NAME` | `*uninit*` | 로봇 이름 문자열 |
| 599 | `$ROB_CATEG` | `[8] of INTEGER` | 모션 그룹별 로봇 카테고리 코드 배열 |
| 600 | `$ROB_ORD_NUM` | `[8] of STRING[5]` | 모션 그룹별 로봇 주문 번호(Order Number) 배열 |
| 601 | `$RPC_TIMEOUT` | `120` | RPC(원격 프로시저 호출) 통신 타임아웃(초) |
| 602 | `$RS232_CFG` | `[4] of RS232_CFG_T` | RS-232C 시리얼 포트별 통신 설정 구조체 배열 |
| 603 | `$RS232_NPORT` | `3` | 사용 가능한 RS-232C 시리얼 포트 개수 |
| 604 | `$RSCH_LOG` | `RSCH_T` | RSCH 로그 설정 및 상태 구조체 |
| 605 | `$RSMAVAILNUM` | `1` | 사용 가능한 재개(Resume) 버퍼/기능 수 |
| 606 | `$RSPACE1` | `[50] of RSPACE_T` | 간섭 방지 영역(Space Check) 1번 영역 설정 배열 |
| 607 | `$RSPACE2` | `RSPACE_T` | 간섭 방지 영역(Space Check) 2번 영역 설정 구조체 |
| 608 | `$RSPACE3` | `RSPACE_T` | 간섭 방지 영역(Space Check) 3번 영역 설정 구조체 |
| 609 | `$RSPACE4` | `RSPACE_T` | 간섭 방지 영역(Space Check) 4번 영역 설정 구조체 |
| 610 | `$RSPACE5` | `RSPACE_T` | 간섭 방지 영역(Space Check) 5번 영역 설정 구조체 |
| 611 | `$RSPACE6` | `RSPACE_T` | 간섭 방지 영역(Space Check) 6번 영역 설정 구조체 |
| 612 | `$RSPACE7` | `RSPACE_T` | 간섭 방지 영역(Space Check) 7번 영역 설정 구조체 |
| 613 | `$RSPACE8` | `RSPACE_T` | 간섭 방지 영역(Space Check) 8번 영역 설정 구조체 |
| 614 | `$RSPACEG` | `RSPACEG_T` | 간섭 방지 영역(Space Check) 그룹 공통 설정 구조체 |
| 615 | `$RSPACE_CFG` | `RSPACE_CFG_T` | 간섭 방지 영역(Space Check) 시스템 구성 설정 구조체 |
| 616 | `$RSPACE_MODE` | `0` | 간섭 방지 영역(Space Check) 동작 모드 설정 |
| 617 | `$RSPACE_S` | `RSPACESR_T` | 간섭 방지 영역(Space Check) 상태/안전 감시 구조체 |
| 618 | `$RSPCWORK_AD` | `264411948` | 간섭 방지 영역(Space Check) 작업 메모리 주소 |
| 619 | `$RSR` | `[20] of BYTE` | RSR(Robot Service Request) 입력 채널별 바이트 설정 |
| 620 | `$RSR_INTVAL` | `0` | RSR 신호 폴링/스캔 주기 설정 |
| 621 | `$RSR_OPTION` | `1` | RSR(로봇 서비스 요청) 동작 옵션 설정 |
| 622 | `$SAF_DO_PULS` | `-1` | 안전 출력(Safety DO) 펄스 설정값 |
| 623 | `$SBR` | `[84] of SBR_T` | 서보(Servo) 파라미터 레코드 배열 |
| 624 | `$SBR2` | `[84] of SBR2_T` | 서보(Servo) 확장 파라미터 레코드 배열 |
| 625 | `$SCAN_TIME` | `8` | I/O 및 백그라운드 시스템 스캔 주기(ms) |
| 626 | `$SCR` | `SCR_T` | 모션 제어 시스템 공통 파라미터 구조체 |
| 627 | `$SCR_GRP` | `SCR_GRP_T` | 모션 그룹별 모션 제어 파라미터 구조체 |
| 628 | `$SEL_DEFAULT` | `16` | SELECT 화면 기본 선택/커서 설정 |
| 629 | `$SEL_HOTSTRT` | `1` | 전원 투입 시 핫 스타트(Hot Start) 선택 설정 |
| 630 | `$SEMIPOWERFL` | `TRUE` | 순시 정전(Semi-power fail) 감지 및 처리 활성화 여부 |
| 631 | `$SEMIPWFDO` | `0` | 순시 정전 발생 시 출력할 DO 번호 설정 |
| 632 | `$SERVENT` | `[40] of SERVENT_T` | TCP/IP 서비스 엔트리(포트/프로토콜) 테이블 |
| 633 | `$SERVICE_KL` | `[30] of STRING[37]` | 서비스 요청 시 실행할 KAREL 프로그램 이름 목록 |
| 634 | `$SERVICE_PRG` | `[30] of STRING[37]` | 서비스 요청에 연결된 TP 프로그램 이름 목록 |
| 635 | `$SERV_DEV` | `'UT1:'` | 서비스/백업 파일 기본 저장 장치 경로 |
| 636 | `$SERV_MAIL` | `0` | 서비스 메일(알림) 기능 설정 |
| 637 | `$SERV_OUTPUT` | `64` | 서비스 기능 출력 대상/옵션 비트 설정 |
| 638 | `$SERV_SAVE` | `0` | 서비스 데이터 자동 저장 옵션 |
| 639 | `$SERV_TYPE` | `0` | 서비스 동작 유형 설정 |
| 640 | `$SFTP_CFG` | `[5] of SFTP_CFG_T` | SFTP 클라이언트/서버 연결 설정 배열 |
| 641 | `$SFZN_CFG` | `SFZN_CFG_T` | 세이프티 존(Safety Zone) 공통 구성 설정 |
| 642 | `$SFZN_GRP` | `SFZN_GRP_T` | 모션 그룹별 세이프티 존(Safety Zone) 설정 |
| 643 | `$SHELL_CFG` | `SHELL_CFG_T` | 쉘(Shell) 애플리케이션 공통 구성 설정 |
| 644 | `$SHELL_CHK` | `[16] of SHELL_CHK_T` | 쉘 시작/실행 조건 체크 항목 배열 |
| 645 | `$SHELL_COMM` | `SHELL_COMM_T` | 쉘(Shell) 통신 인터페이스 설정 구조체 |
| 646 | `$SHELL_WRK` | `SHELL_WRK_T` | 쉘(Shell) 작업 상태 및 내부 변수 구조체 |
| 647 | `$SHFTOV_ENB` | `0` | SHIFT+오버라이드 키 속도 조절 단계 기능 활성화 여부 |
| 648 | `$SHOW_REG_UI` | `0` | UI 상에서 레지스터 화면 표시 옵션 설정 |
| 649 | `$SIMIOFWDLM` | `SIMIOFWDLM_T` | 시뮬레이션 I/O 포워드 리미트 설정 구조체 |
| 650 | `$SI_UNIT_ENB` | `FALSE` | 국제표준단위(SI 단위계) 표시 활성화 여부 |
| 651 | `$SLC_RETRY` | `2` | SLC(직렬 링크/통신) 재시도 횟수 |
| 652 | `$SME_CFG` | `SME_CFG_T` | SME 구성 설정 구조체 |
| 653 | `$SME_GRP` | `SME_GRP_T` | 모션 그룹별 SME 설정 구조체 |
| 654 | `$SMH_MADE` | `SMH_MADE_T` | SMH 생성 상태 정보 구조체 |
| 655 | `$SMON_ALIAS` | `[40] of STRING[101]` | 시스템 모니터(SMON) 명령어 별칭(Alias) 목록 |
| 656 | `$SMON_DEFPROG` | `'*SYSTEM*'` | 시스템 모니터(SMON) 기본 대상 프로그램 이름 |
| 657 | `$SMON_RECALL` | `[40] of STRING[125]` | 시스템 모니터(SMON) 이전 명령어 이력 목록 |
| 658 | `$SNPX_ASG` | `[80] of SNPX_ASG_T` | SNPX(GE/HMI 통신) 데이터 매핑 할당 테이블 |
| 659 | `$SNPX_PARAM` | `SNPX_PARAM_T` | SNPX 통신 프로토콜 파라미터 설정 |
| 660 | `$SNTP_CFG` | `SNTP_CFG_T` | SNTP(네트워크 시간 동기화) 클라이언트 설정 구조체 |
| 661 | `$SNTP_CUSTOM` | `SNTP_CUSTOM` | SNTP 사용자 정의 설정 구조체 |
| 662 | `$SOFT_KB_CFG` | `0` | 소프트 키보드(화면 키보드) 구성 설정 |
| 663 | `$SOPIN_SIM` | `[16] of INTEGER` | SOP(표준 조작반) 입력 시뮬레이션 상태 배열 |
| 664 | `$SRVNORDY_DO` | `TRUE` | 서보 미준비(Servo Not Ready) 상태의 DO 출력 활성화 여부 |
| 665 | `$SRVQSTP_DSB` | `[8] of INTEGER` | 모션 그룹별 서보 급정지(Quick Stop) 비활성화 설정 |
| 666 | `$SSR` | `SSR_T` | SSR(시스템 상태/서보 레코드) 설정 구조체 |
| 667 | `$STARTUP_DBG` | `0` | 시스템 부팅/시작 시 디버그 출력 레벨 |
| 668 | `$STOP_ON_ERR` | `FALSE` | 에러 발생 시 프로그램/태스크 정지 여부 |
| 669 | `$STOP_PTN` | `'C'` | 정지 패턴(Stop Pattern) 모드 지정 문자 |
| 670 | `$STRING_PRM` | `TRUE` | TP 명령어 문자열 파라미터 지원 활성화 여부 |
| 671 | `$STYLE_COMNT` | `[32] of STRING[17]` | 스타일(Style) 번호별 코멘트 문자열 배열 |
| 672 | `$STYLE_COUNT` | `32` | 등록 가능한 최대 스타일(Style) 개수 |
| 673 | `$STYLE_ENAB` | `[32] of BOOLEAN` | 스타일(Style) 번호별 사용 활성화 여부 배열 |
| 674 | `$STYLE_MENU` | `1` | 스타일 선택 메뉴 표시/동작 모드 설정 |
| 675 | `$STYLE_NAME` | `[32] of STRING[37]` | 스타일(Style) 번호별 연결된 프로그램 이름 배열 |
| 676 | `$SVDT_GRP` | `SVDT_GRP_T` | 모션 그룹별 서보 데이터(SVDT) 설정 구조체 |
| 677 | `$SVPRG_COUNT` | `0` | 서보 프로그램(SVPRG) 개수 카운트 |
| 678 | `$SVPRG_ENB` | `FALSE` | 서보 프로그램(SVPRG) 기능 활성화 여부 |
| 679 | `$SVPRM_ENB` | `0` | 서보 파라미터(SVPRM) 기능 활성화 플래그 |
| 680 | `$SVPRM_UPD` | `[84] of SVPRM_UPD_T` | 서보 파라미터 업데이트 정보 배열 |
| 681 | `$SV_INFO` | `SV_INFO_T` | 서보 시스템 정보(버전/상태 등) 구조체 |
| 682 | `$SYSDEBUG` | `0` | 시스템 디버그 모드/레벨 설정 |
| 683 | `$SYSDSP_PASS` | `0` | 시스템 디스플레이 접근 비밀번호/플래그 |
| 684 | `$SYSLOG` | `SYSLOG_T` | 시스템 로그(SYSLOG) 기록 설정 및 상태 구조체 |
| 685 | `$SYSLOG_MPC` | `SYSLOG_T` | MPC 관련 시스템 로그 설정 구조체 |
| 686 | `$SYSLOG_SAV` | `SYSLOG_SAV_T` | 시스템 로그 파일 자동 저장 설정 구조체 |
| 687 | `$SYSTEM_TIME` | `SYSTEM_TIMER` | 시스템 타이머(경과 시간 등) 구조체 |
| 688 | `$SYSTSKMEM` | `[512] of SHORT` | 시스템 태스크 메모리 할당/사용 정보 배열 |
| 689 | `$SYS_CONFIG` | `SSCBK_T` | 시스템 하드웨어/소프트웨어 기본 구성 구조체 |
| 690 | `$T1SVGUNSPD` | `250` | T1 모드에서 서보 건 최대 이동 속도 제한(mm/s) |
| 691 | `$T2MODE_LIM` | `T2MODE_LIM_T` | T2(고속 티칭) 모드 속도/동작 제한 설정 구조체 |
| 692 | `$T2SPDLIM` | `T2SPDLIM_T` | T2 모드 TCP/관절 속도 제한 세부 설정 구조체 |
| 693 | `$TABUI_DCS` | `TABUI_DCS_T` | 태블릿 UI용 DCS 화면 설정 구조체 |
| 694 | `$TABUI_EDIT` | `TABUI_EDIT_T` | 태블릿 UI 편집기 설정 구조체 |
| 695 | `$TABUI_SCRN` | `TABUI_SCRN` | 태블릿 UI 화면 구성 설정 구조체 |
| 696 | `$TA_DISP_ENB` | `TRUE` | 태스크/티치 어시스트 화면 표시 활성화 여부 |
| 697 | `$TBC2_GRP` | `TBC2_GRP_T` | 모션 그룹별 TBC2 제어 설정 구조체 |
| 698 | `$TBCCFG` | `TBCCFG_T` | TBC(Time Based Control) 공통 구성 설정 |
| 699 | `$TBCSG_GRP` | `TBCSG_GRP_T` | 모션 그룹별 TBC 관련 설정 구조체 |
| 700 | `$TBC_GRP` | `TBC_GRP_T` | 모션 그룹별 TBC 제어 설정 구조체 |
| 701 | `$TBJ2_GRP` | `TBJ2_GRP_T` | 모션 그룹별 TBJ2(시간 기준 조그) 설정 구조체 |
| 702 | `$TBJCFG` | `TBJCFG_T` | TBJ(Time Based Jog) 공통 구성 설정 |
| 703 | `$TBJOP_GRP` | `TBJOP_GRP_T` | 모션 그룹별 TBJ 옵션 설정 구조체 |
| 704 | `$TBJ_GRP` | `TBJ_GRP_T` | 모션 그룹별 TBJ 제어 설정 구조체 |
| 705 | `$TCPIPCFG` | `TCPIPCFG_T` | TCP/IP 네트워크 설정(IP, 서브넷 등) 구조체 |
| 706 | `$THRESTABLE` | `[16] of TP_THR_TABLE` | TP 쓰레드(Thread) 우선순위/리소스 테이블 |
| 707 | `$THRRDITABLE` | `[8] of TP_THR_TABLE` | TP RDI(로봇 디지털 입력) 관련 쓰레드 테이블 |
| 708 | `$THRRDOTABLE` | `[8] of TP_THR_TABLE` | TP RDO(로봇 디지털 출력) 관련 쓰레드 테이블 |
| 709 | `$THRSDITABLE` | `[32] of TP_THR_TABLE` | TP SDI(디지털 입력) 관련 쓰레드 테이블 |
| 710 | `$THRSITABLE` | `[16] of TP_THR_TABLE` | TP SI(시스템 입력) 관련 쓰레드 테이블 |
| 711 | `$THRTABLENUM` | `[5] of SHORT` | TP 쓰레드 테이블별 엔트리 개수 배열 |
| 712 | `$THR_CFG` | `THR_CFG_T` | TP 쓰레드/스로틀 구성 설정 구조체 |
| 713 | `$TICK_RATE` | `2` | 시스템 틱(Tick) 주기(ms) |
| 714 | `$TIMEBF_TTS` | `1` | 타임 버퍼(Time Before) TTS 설정 |
| 715 | `$TIMEBF_VER` | `3` | 타임 버퍼(Time Before) 기능 버전 번호 |
| 716 | `$TIMER` | `[20] of TIMER_T` | 프로그램용 범용 타이머(TIMER[1..20]) 상태 배열 |
| 717 | `$TIMER_NUM` | `20` | 사용 가능한 범용 타이머 총 개수 |
| 718 | `$TMI_CHAN` | `32` | TMI 통신 채널 수 |
| 719 | `$TMI_DBGLVL` | `0` | TMI 디버그 로그 레벨 |
| 720 | `$TMI_ETHERAD` | `[4] of STRING[17]` | TMI 이더넷 IP 주소 배열 |
| 721 | `$TMI_ROUTER` | `'ROUTER'` | TMI 라우터 식별자 문자열 |
| 722 | `$TMI_SNMASK` | `[4] of STRING[17]` | TMI 서브넷 마스크 배열 |
| 723 | `$TOOLOFS_DIS` | `FALSE` | 툴 오프셋(TOOL_OFFSET) 명령 비활성화 여부 |
| 724 | `$TORQCTRL` | `TORQCTRL_T` | 토크 제어(Torque Control) 기능 설정 구조체 |
| 725 | `$TPABRT_USED` | `FALSE` | 티치 펜던트(TP) Abort(중단) 기능 사용 여부 |
| 726 | `$TPE_DETAIL` | `0` | TP 프로그램 에디터 상세 표시 설정 |
| 727 | `$TPGL_CONFIG` | `TPGL_CONF_T` | 티치 펜던트 그래픽(TPGL) 구성 설정 |
| 728 | `$TPGL_OUTPUT` | `TPGL_OUT_T` | 티치 펜던트 그래픽(TPGL) 출력 상태 구조체 |
| 729 | `$TPOFF_LIM` | `0` | TP 스위치 OFF 시 속도/동작 제한 설정 |
| 730 | `$TPON_SVOFF` | `FALSE` | TP 활성화 스위치 ON 시 서보 OFF 처리 여부 |
| 731 | `$TPP_MON` | `TPP_MON_T` | TP 프로그램 모니터 상태 및 설정 구조체 |
| 732 | `$TPSTRTCHK` | `TPSTRTCHK_T` | TP 프로그램 시작 전 조건 체크 설정 구조체 |
| 733 | `$TPVTCOMPAT` | `FALSE` | 구버전 TP 가상 단자 호환 모드 여부 |
| 734 | `$TPVWVAR` | `TPVWVAR_T` | TP 뷰(화면 표시) 관련 변수 구조체 |
| 735 | `$TP_CURSCRN` | `[4] of TP_CURSCRN_T` | TP 현재 화면(분할 창 포함) 상태 배열 |
| 736 | `$TP_DEFPROG` | `'RSR0001'` | TP 기본 선택 프로그램 이름 |
| 737 | `$TP_DISPLAY` | `0` | TP 디스플레이 출력/모드 설정 |
| 738 | `$TP_INST_MSK` | `[2] of INTEGER` | TP 명령어 표시 마스크 비트 배열 |
| 739 | `$TP_INUSER` | `FALSE` | TP가 현재 유저 화면(USER 메뉴) 표시 중인지 여부 |
| 740 | `$TP_LCKUSER` | `FALSE` | TP 유저 화면 잠금(Lock) 활성화 여부 |
| 741 | `$TP_QUICKMEN` | `FALSE` | TP 퀵 메뉴(Quick Menu) 표시 활성화 여부 |
| 742 | `$TP_SCREEN` | `'tpsc'` | TP 메인 화면 디바이스 이름 |
| 743 | `$TP_USERSCRN` | `'t_sc'` | TP 유저 화면 디바이스 이름 |
| 744 | `$TP_USESTAT` | `FALSE` | TP 상태 화면 사용 여부 |
| 745 | `$TRACE_CFG` | `TRACE_CFG_T` | 데이터 트레이스(Trace) 기록 구성 설정 구조체 |
| 746 | `$TRACE_CHNL` | `[9] of TRACE_CHNL_T` | 데이터 트레이스 채널(1~9) 설정 배열 |
| 747 | `$TRACE_ITEM` | `[20] of TRACE_ITEM_T` | 데이터 트레이스 모니터링 항목(1~20) 배열 |
| 748 | `$TSCFG` | `TSCFG_T` | 터치 센싱(TS) 기능 구성 설정 구조체 |
| 749 | `$TSR_GRP` | `TSR_GRP_T` | 모션 그룹별 TSR 설정 구조체 |
| 750 | `$TSSCB` | `[12] of TSSCB_T` | 태스크/터치 센싱 제어 블록(TSSCB) 배열 |
| 751 | `$TUTORIAL` | `TUTORIAL_T` | 튜토리얼(안내) 기능 설정 구조체 |
| 752 | `$TV_CONFIG` | `TV_CONFIG_T` | TP 비전(TV) 구성 설정 구조체 |
| 753 | `$TV_OUTPUT` | `TV_OUTPUT_T` | 비전/TV 출력 상태 구조체 |
| 754 | `$TX` | `TX_T` | 통신/트랜잭션(TX) 제어 설정 구조체 |
| 755 | `$TXRAM` | `TXRAM_T` | TX RAM 버퍼 및 메모리 설정 구조체 |
| 756 | `$TX_SCREEN` | `[10] of TXSCREEN_T` | TX 화면 인스턴스 설정 배열 |
| 757 | `$UALRM_MSG` | `[10] of STRING[29]` | 사용자 알람(UALM[1..10]) 메시지 문자열 배열 |
| 758 | `$UALRM_SEV` | `[10] of BYTE` | 사용자 알람(UALM[1..10]) 심각도 코드 배열 |
| 759 | `$UECFG` | `UECFG_T` | 사용자 에러(User Error) 공통 구성 설정 |
| 760 | `$UEGRP` | `UEGRP_T` | 모션 그룹별 사용자 에러(UE) 설정 구조체 |
| 761 | `$UI_BBL_NOTE` | `BBL_NT_WND_T` | UI 말풍선(Bubble Note) 알림창 설정 구조체 |
| 762 | `$UI_CONFIG` | `UI_CONFIG_T` | iPendant 사용자 인터페이스(UI) 공통 설정 |
| 763 | `$UI_CURSCRN` | `[8,4] of TP_CURSCRN>` | UI 장치 및 분할 창별 현재 화면 상태(2차원 배열) |
| 764 | `$UI_CUSTOM` | `[5] of UI_CUSTOM_T` | UI 사용자 정의 화면/메뉴 설정 배열 |
| 765 | `$UI_DEFPROG` | `[8] of STRING[37]` | UI 세션별 기본 선택 프로그램 이름 배열 |
| 766 | `$UI_FCTNFAV` | `[10] of UI_FCTNFAV_T` | UI FCTN 즐겨찾기 항목 설정 배열 |
| 767 | `$UI_FKEYDATA` | `[9] of UI_FKEYDAT_T` | UI 펑션 키(F-Key) 할당 데이터 배열 |
| 768 | `$UI_INUSER` | `[8] of BOOLEAN` | UI 세션별 유저 화면(USER) 활성화 여부 배열 |
| 769 | `$UI_MENHIST` | `[5] of UI_MENHIS_T` | UI 메뉴 탐색 이력(History) 배열 |
| 770 | `$UI_PANEDATA` | `[9] of UI_PANEDAT_T` | UI 분할 창(Pane) 데이터 설정 배열 |
| 771 | `$UI_PANELINK` | `[5] of UI_PANELNK_T` | UI 분할 창 링크(연동) 설정 배열 |
| 772 | `$UI_POSTYPE` | `[9] of INTEGER` | UI 위치 데이터 표시 형식(직교/관절 등) 배열 |
| 773 | `$UI_QUICKMEN` | `[8] of BOOLEAN` | UI 세션별 퀵 메뉴 사용 여부 배열 |
| 774 | `$UI_RESTORE` | `[5] of UI_USRVIEW_T` | UI 화면 복원(Restore) 뷰 설정 배열 |
| 775 | `$UI_SCREEN` | `[8] of STRING[5]` | UI 세션별 활성 화면 코드/이름 배열 |
| 776 | `$UI_STATE` | `[5] of INTEGER` | UI 상태 플래그 배열 |
| 777 | `$UI_TOPMENU` | `[10] of UI_TOPMENU_T` | UI 상단 메뉴(MENU) 구성 배열 |
| 778 | `$UI_USERSCRN` | `[8] of STRING[5]` | UI 세션별 유저 화면 디바이스 이름 배열 |
| 779 | `$UI_USERVIEW` | `[10] of UI_USRVIEW_T` | UI 사용자 뷰(USRVIEW) 화면 설정 배열 |
| 780 | `$UMR` | `UMR_T` | UMR(유저 메모리/레코드) 설정 구조체 |
| 781 | `$UNDO_CFG` | `UNDO_CFG_T` | TP 프로그램 편집 실행 취소(Undo) 기능 설정 |
| 782 | `$UOP_CRM5` | `TRUE` | UOP(사용자 조작반) CRM5 커넥터 할당 활성화 여부 |
| 783 | `$UPDATE` | `'None'` | 시스템 소프트웨어 업데이트 상태/경로 문자열 |
| 784 | `$USER_INFO` | `[8] of USER_INFO_T` | 로그인/사용자 정보 배열(최대 8개) |
| 785 | `$USER_OFFSET` | `USER_OFFST_T` | 유저 오프셋(User Offset) 설정 구조체 |
| 786 | `$USER_WORK` | `USER_WORK_T` | 사용자 작업(User Work) 상태 구조체 |
| 787 | `$USEUFRAME` | `TRUE` | 프로그램 실행/티칭 시 유저 프레임(UFRAME) 사용 여부 |
| 788 | `$USRTOL_ABRT` | `FALSE` | 사용자 툴(User Tool) 허용오차 초과 시 중단 여부 |
| 789 | `$USRTOL_ENB` | `TRUE` | 사용자 툴(User Tool) 검증/허용오차 기능 활성화 여부 |
| 790 | `$USRTOL_GRP` | `[8] of USRTOL_GRP_T` | 모션 그룹별 사용자 툴 허용오차 설정 배열 |
| 791 | `$USRTOL_MSK` | `0` | 사용자 툴 허용오차 검사 대상 마스크 비트 |
| 792 | `$USRTOL_NAME` | `*uninit*` | 사용자 툴 허용오차 설정 이름 |
| 793 | `$USR_EVNT` | `0` | 사용자 이벤트(User Event) 플래그/번호 |
| 794 | `$USR_EV_CFG` | `[10] of USR_EV_CFG_T` | 사용자 이벤트 구성 설정 배열(10개) |
| 795 | `$USR_EV_WRK` | `[10] of USR_EV_WRK_T` | 사용자 이벤트 작업 상태 배열(10개) |
| 796 | `$VARS_CONFIG` | `VARS_CONFIG_` | 시스템 변수 화면/저장 구성 설정 구조체 |
| 797 | `$VCMR_GRP` | `VCMR_GRP_T` | 모션 그룹별 비전 카메라/캘리브레이션(VCMR) 설정 |
| 798 | `$VCRSM_CFG` | `VCRSM_CFG_T` | 비전/재개(VCRSM) 기능 구성 설정 구조체 |
| 799 | `$VCWM_CFG` | `VCWM_CFG_T` | 비전 좌표계 워킹(VCWM) 공통 구성 설정 |
| 800 | `$VCWM_GRP` | `[8] of VCWM_GRP_T` | 모션 그룹별 VCWM 설정 배열 |
| 801 | `$VDATE` | `'07/21/2026'` | 시스템 소프트웨어 빌드/버전 날짜 |
| 802 | `$VERSION` | `'V9.40575 7/10>'` | 제어기 시스템 소프트웨어 버전 문자열 |
| 803 | `$VGRID_CFG` | `VGRID_CFG_T` | 비전 캘리브레이션 그리드(Grid) 구성 설정 |
| 804 | `$VIA_WORK` | `VIA_WORK_T` | 경유점(Via) 작업 처리 상태 구조체 |
| 805 | `$VISIONTMOUT` | `3000` | 비전 명령 실행 타임아웃 시간(ms) |
| 806 | `$VISION_CFG` | `VISION_CFG_T` | iRVision 비전 시스템 공통 구성 설정 |
| 807 | `$VISION_GRP` | `[8] of VISION_GRP_T` | 모션 그룹별 비전 시스템 설정 배열 |
| 808 | `$VIS_GE_CFG` | `VIS_GE_CFG_T` | 비전 GigE 카메라 구성 설정 구조체 |
| 809 | `$VIS_LOGREG` | `VIS_LOGREG_T` | 비전 결과 레지스터 로깅 설정 구조체 |
| 810 | `$VLEXE_CFG` | `VLEXE_CFG_T` | 비전/모션 실행(VLEXE) 구성 설정 |
| 811 | `$VRTD_FILTER` | `[2] of VRTD_FILT_T` | 비전 실시간 데이터(VRTD) 필터 설정 배열 |
| 812 | `$VSHIFTMENU` | `[10] of CUSTOMMENU_T` | 비전 시프트(Vision Shift) 메뉴 항목 배열 |
| 813 | `$VSHIFT_CFG` | `VSFT_CFG_T` | 비전 시프트(Vision Shift) 기능 구성 설정 |
| 814 | `$VSMO_CFG` | `VSMO_CFG_T` | 비전 서보/모션(VSMO) 기능 설정 구조체 |
| 815 | `$VSMO_TMP` | `VSMO_TMP_T` | 비전 모션 임시 연산 데이터 구조체 |
| 816 | `$VSMO_VAL` | `VSMO_VAL_T` | 비전 모션 현재 결과/값 구조체 |
| 817 | `$VZDT_CFG` | `VZDT_CFG_T` | ZDT(Zero Down Time) 비전 관련 설정 구조체 |
| 818 | `$WAITRELEASE` | `FALSE` | WAIT 명령 대기 강제 해제/바이패스 플래그 |
| 819 | `$WAITTMOUT` | `3000` | WAIT 명령 타임아웃 기본 설정값 |
| 820 | `$WAIT_ACTIVE` | `FALSE` | 현재 WAIT 조건 대기 상태 활성화 여부 |
| 821 | `$WAIT_DATA` | `WAIT_DATA_T` | 현재 WAIT 명령 상태 및 상세 데이터 구조체 |
| 822 | `$WAIT_RDISP` | `TRUE` | WAIT 대기 중 실시간 화면 표시 여부 |
| 823 | `$XVRCFG` | `XVRCFG_T` | 확장 변수/XVR 기능 설정 구조체 |
| 824 | `$ZABC_GRP` | `ZABC_GRP_T` | ZABC(영점/서보 캘리브레이션) 그룹별 설정 구조체 |
| 825 | `$ZDT_ACTVSPT` | `ZDT_ACTVSPT` | ZDT(Zero Down Time) 활성 감시 포인트 정보 |
| 826 | `$ZDT_DCSCHG` | `ZDT_DCSCHG_T` | ZDT DCS 설정 변경 감시 및 이력 구조체 |
| 827 | `$ZIP_CFG` | `ZIP_CFG_T` | 데이터 압축(ZIP) 백업/전송 설정 구조체 |
| 828 | `$ZMPCF_G` | `ZMPCF_GRP_T` | ZMP(Zero Moment Point) 설정 그룹 데이터 |
| 829 | `$ZMP_GRP` | `ZMPOS_GRP_T` | ZMP 위치 및 모션 그룹 데이터 |
| 830 | `$ZPCFG` | `ZP_CFG_T` | ZP(Zone/Zero Position) 기능 설정 구조체 |
| 831 | `$ZP_CYLINDER` | `[3] of ZP_CYLINDER_` | ZP 원통형(Cylinder) 영역 정의 배열 |
| 832 | `$ZP_GRP` | `ZP_GRP_T` | ZP 그룹별 설정 및 상태 데이터 |
| 833 | `$ZP_SPHERE` | `[3] of ZP_SPHERE_T` | ZP 구형(Sphere) 영역 정의 배열 |
| 834 | `$ZZZ` | `0` | 시스템 변수 목록의 끝을 나타내는 더미(Dummy) 변수 |
