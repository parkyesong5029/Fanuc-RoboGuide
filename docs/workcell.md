# 로봇과 워크셀 조작

## 기종과 설치 방향

**셀 구성**의 기종 목록에서 로봇을 고릅니다. LR Mate 200iD/7L은 바닥, 천장, 벽면 세 가지 설치 방향을 지원합니다. 수정 전 기본 워크셀은 기종을 바꾸면 작업대와 받침대 높이, 기본 그리퍼가 새 기종에 맞춰집니다. 설비나 그리퍼 등을 편집한 워크셀은 기존 배치를 유지하므로 기종 변경 후 간섭을 확인하세요.

## 설비를 배치하고 수정하는 방법

1. **빠른 배치**에서 그림과 치수를 보고 항목을 누릅니다. 마우스로 3D 화면까지 끌면 놓은 곳에 배치할 수 있습니다.
2. 배치 결과의 **위치 편집**을 눌러 위치와 회전을 조정합니다. 이미 놓인 설비는 **워크셀·CAD → 장애물·설비**의 목록에서도 선택할 수 있습니다.
3. 직접 만들 때는 모양과 치수를 입력하고 **설비 추가**를 누릅니다. **3D 그리기**를 사용하면 뷰포트에서 바닥 영역을 지정할 수 있습니다.
4. **3D CAD**에서 STL, OBJ, GLB 파일을 불러옵니다. **그리퍼**에서는 툴 종류와 치수를 선택합니다. 툴 외형을 교체해도 티칭용 UTOOL 값은 별도로 관리됩니다.
5. **가상 PLC**에서 PLC 실행 상태와 로봇 I/O 연동 여부를 확인합니다. **I/O 모니터**는 양쪽 신호의 대응 관계를, **래더 모니터**는 논리 상태를 표시합니다. 단계 지정은 PLC와 M100을 켜고 선택한 단계로 이동합니다.

## iPendant 화면 나누기

단일 화면에서 **DISP**를 누릅니다. 화면이 이미 나뉘어 있으면 **DISP** 또는 **Ctrl+D**로 조작할 창을 바꾸고, **SHIFT + DISP**로 메뉴를 다시 엽니다. 창의 제목줄을 눌러 직접 선택할 수도 있습니다.

| DISPLAY 메뉴 | 동작 |
| --- | --- |
| 1 Single | 첫 번째 창을 표시합니다. |
| 2 Double | 좌우 두 창에 서로 다른 화면을 띄웁니다. |
| 3 Triple | 왼쪽 한 창과 오른쪽 위·아래 두 창을 독립적으로 사용합니다. 각 EDIT 창은 프로그램과 커서 위치를 기억합니다. |
| 4 Status/Single | 왼쪽에는 위치, 조작반, 정지 신호 중 하나를 표시하고 오른쪽 창에서 작업합니다. 한 번 더 선택하면 상태 종류를 바꿀 수 있습니다. |
| 5 Related Views | 현재 작업과 연관된 화면을 엽니다. PREV로 돌아갑니다. 연결 목록은 시뮬레이터가 지원하는 화면에 맞췄습니다. |
| 6 Maximize / Restore | 현재 창을 크게 보거나 분할 상태로 복원합니다. 단일 화면에서는 TP 전용 보기로 전환합니다. |

## 외형 참고 자료와 범위

- [LR Mate 200iD/7L 제품 사진](https://www.fanuc.eu/uk-en/product/robot/lr-mate-200id7l)과 [FANUC LR Mate 도면](https://www.fanuc.co.jp/en/product/catalog/pdf/robot/LRMateiD%28E%29-07c.pdf#page=2)을 참고해 베이스와 팔꿈치 포크, 전완 덮개를 구성했습니다.
- [M-20iB/25](https://www.fanuc.eu/eu-en/product/robot/m-20ib25)의 밀폐형 외장과 [M-20iD/35](https://www.fanuc.eu/eu-en/product/robot/m-20id35), [ARC Mate 120iD/35](https://www.fanuc.eu/eu-en/product/robot/arc-mate-120id35)의 곡선형 암, 배선, 손목을 구분해 표현했습니다.
- [R-30iB Plus](https://www.fanucamerica.com/products/controller-series/r-30ib-plus), [영문 키패드 실물 사진](https://www.fanuc-controller.com/fanuc-robot-parts-and-spare-parts/a05b-2255-c101emh.html), [기본 조작 매뉴얼의 분할 화면 설명](https://robochallenge.pl/wp-content/uploads/2021/10/R-30iB_Plus_basic_operator_manual_B-83284EN_09_Robo_Challenge.pdf#page=36)을 참고했습니다.

3D 외형은 공개 사진과 치수를 바탕으로 작성한 근사 모델입니다. 기존 관절 기준점과 좌표계를 사용하며, 충돌 계산과 스냅은 기존 단순 형상과 불러온 CAD 데이터를 기준으로 합니다. 조립 세부, 배선, 설치 받침대 등 시각화 요소는 독립 충돌체로 검사하지 않습니다. 실제 설치 치수나 안전 여유를 판정하는 용도로는 사용할 수 없습니다.
