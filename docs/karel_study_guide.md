# FANUC KAREL (`.KL`) 입문 및 실전 작성 가이드

- **작성일**: 2026-12-08
- **대상**: 화낙 TP(`R[ ]`, `PR[ ]`, `DI/DO`, `IF`, `CALL`) 사용자를 위한 실기 `ktrans` 호환 KAREL 기초·실전 정리

---

## 1. KAREL 개발 및 실기 투입 흐름
1. **작성 (`.KL`)**: 메모장·VS Code 등에서 ASCII 텍스트로 작성 (`파일명.kl`, 파일명과 `PROGRAM 이름` 일치 필수)
2. **컴파일 (`.KL` → `.PC`)**: 화낙 공식 **정품 ROBOGUIDE / WinOLPC (`ktrans.exe`)**로 `.PC` (P-Code 바이너리) 생성
   - 정품 30일 무료 체험판에서 한 번 컴파일해 둔 `.PC` 파일은 체험 기간 종료 후에도 실기(`R632 KAREL` 옵션 보유 기체)에서 영구 실행 가능
   - `.PC`는 팬던트에서 열기·수정·`.LS` 역변환이 불가하여 핵심 로직(팔레타이징·최단각 보정 등)의 보안/노하우 보호에 최적화됨
3. **로봇 로드**: USB로 `.PC` 로드 후 TP 프로그램에서 `CALL 프로그램명`으로 호출

---

## 2. KAREL 프로그램의 기본 4구역 뼈대
항상 아래 4구역 순서대로 작성한다.

```pascal
PROGRAM MY_TEST            -- 1) 프로그램 이름 (영문 대문자·숫자·_ 최대 12자)
%NOLOCKGROUP               -- 2) 컴파일러 지시어 (모션 없이 계산만 할 때 필수!)
%COMMENT = 'FIRST KAREL'

VAR                        -- 3) 사용할 변수 미리 선언 (BEGIN 안에서 새로 선언 불가)
  cnt    : INTEGER         --    정수
  dist   : REAL            --    소수
  ok     : BOOLEAN         --    TRUE / FALSE
  pos1   : XYZWPR          --    직교좌표 (x, y, z, w, p, r)
  status : INTEGER         --    내장함수 실행 결과코드 (0이면 정상)

BEGIN                      -- 4) 실제 실행 코드
  cnt = 10
  dist = 25.5
  IF cnt > 5 THEN
    WRITE('CNT OK', CR)    --    팬던트 USER 화면 출력
  ENDIF
END MY_TEST                -- 프로그램 끝 (이름 일치 필수)
```

### 기본 문법 규칙
- 주석: `--` (TP의 `!`와 동일)
- 줄 끝에 `;` **안 붙임** (줄바꿈이 문장 끝)
- 대입도 `=`, 비교도 `=`, 다름은 `<>`

---

## 3. 필수 `%` 컴파일러 지시어
- `%NOLOCKGROUP`: 모션 없이 계산·통신·레지스터 처리만 할 때 필수 (미지정 시 TP `CALL` 시 모션 그룹 충돌 알람 발생)
- `%NOPAUSE = ERROR + COMMAND + TPENABLE`: 일시정지/TP ON 시에도 멈추지 않고 유지 (백그라운드용)
- `%COMMENT = '설명'`: 팬던트 `SELECT` 목록 표시용 코멘트 (최대 16자)

---

## 4. TP 명령어 ↔ KAREL 1:1 변환표

| TP 명령어 | KAREL 작성법 | 비고 |
| --- | --- | --- |
| `R[111]` 읽기 | `GET_REG(111, r_flg, i_val, r_val, status)` | `r_flg=TRUE`면 소수(`r_val`), `FALSE`면 정수(`i_val`) |
| `R[111] = 10` | `SET_INT_REG(111, 10, status)` | 정수 쓰기 (소수는 `SET_REAL_REG`) |
| `PR[30]` 읽기 | `pos1 = GET_POS_REG(30, status)` | `pos1 : XYZWPR` |
| `PR[20] = pos1` | `SET_POS_REG(20, pos1, status)` | 직교좌표 저장 |
| `PR[20,1]` (X축) | `pos1.x` (`.y`, `.z`, `.w`, `.p`, `.r`) | 점(`.`)으로 축 직접 접근 |
| `DI[1]` / `DO[1]=ON` | `DIN[1]` / `DOUT[1] = ON` | 배열 형태 |
| `CALL A(AR[1])` 받기 | `GET_TPE_PRM(1, d_type, i_val, r_val, s_val, status)` | TP 인수 읽기 |
| `IF ... THEN ... ENDIF` | `IF 조건 THEN ... ELSE ... ENDIF` | TP와 동일 |
| 반복문 | `FOR i = 1 TO 10 DO ... ENDFOR` | `WHILE 조건 DO ... ENDWHILE` |

---

## 5. 연습 미션 1 (초급) — `ADD_ONE.KL` (`R[112] = R[111] + 1`)

```pascal
PROGRAM ADD_ONE
%NOLOCKGROUP
%COMMENT = 'R112 = R111 + 1'

VAR
  real_flag : BOOLEAN   -- R[111]에 들어있는 값이 소수(TRUE)인지 정수(FALSE)인지
  i_val     : INTEGER   -- 정수일 때 값이 담기는 변수
  r_val     : REAL      -- 소수일 때 값이 담기는 변수
  status    : INTEGER   -- 내장함수 실행 결과 (0 = 정상)

BEGIN
  -- 1. R[111] 읽기
  GET_REG(111, real_flag, i_val, r_val, status)

  -- 2. 읽기 성공했을 때만 계산 후 R[112]에 쓰기
  IF status = 0 THEN
    IF real_flag = TRUE THEN
      SET_REAL_REG(112, r_val + 1.0, status)
    ELSE
      SET_INT_REG(112, i_val + 1, status)
    ENDIF
  ENDIF

END ADD_ONE
```

### 다음 연습 미션 2 (중급 — 직접 작성 예정)
- 목표: `PR[30]`을 읽어서 `Z`값만 `+ 100.0` 올린 뒤 `PR[20]`에 저장
- 힌트: `GET_POS_REG(30, status)` → `pos1.z = pos1.z + 100.0` → `SET_POS_REG(20, pos1, status)`
