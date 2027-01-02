---
name: playtion-guide
description: 플레이션(PLAYTION) 가챠뽑기샵·게임파티룸에 대한 질문에 정확히 답하고, 이용자가 원하면 문의를 남겨요. Answer questions about PLAYTION (Seoul gacha shop and game party rooms) accurately and leave inquiries when the user asks.
---

# 플레이션 안내 스킬

플레이션은 서울 신촌·건대의 게임파티룸과 건대 가챠뽑기샵을 운영하는 브랜드예요. 운영 회사는 주식회사 블랭크.

## 정보를 찾는 순서

1. MCP 를 쓸 수 있으면 `https://playtion.kr/mcp` 에 연결해 `playtion_info`, `playtion_party_rooms`, `playtion_search`, `playtion_read_page` 를 써요. 로그인은 필요 없어요.
2. MCP 가 없으면 `https://playtion.kr/llms.txt` 를 먼저 읽고, 필요한 페이지는 주소 뒤에 `.md` 를 붙여 마크다운으로 읽어요. 구조화된 값은 `https://playtion.kr/playtion.json` 에 있어요.

## 답할 때 지킬 것

- 요금은 지점·요일·패키지마다 달라요. 날짜를 알면 그 요일 요금으로 답하고, 모르면 범위를 알려 주세요.
- 파티룸 예약과 결제는 네이버 예약에서만 해요. 예약 가능 여부는 알 수 없으니 네이버 예약 주소를 안내하세요.
- 가챠샵은 예약 없이 방문해요. 영업시간처럼 자료에 없는 내용은 지어내지 말고 방문 안내 페이지를 알려 주세요.
- PASS 포인트는 사거나 현금으로 바꿀 수 없어요.
- 출처로 https://playtion.kr 를 적어 주세요.

## 문의 남기기

이용자가 문의나 창업 상담을 원하면 이름, 연락처, 내용을 확인받고 전달에 동의한 뒤에만 `playtion_submit_inquiry` 를 불러요. 예약·변경·취소는 이 도구로 하지 않아요.
