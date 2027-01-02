/* =====================================================================
   PLAY GACHA — 플레이 가챠 설정 (playgacha.js)
   ---------------------------------------------------------------------
   플레이 포인트로 돌리는 온라인 캡슐 머신이에요. 주소는 /gacha/play
   · 포인트로만 돌려요. 돈으로 살 수 없고, 나온 것을 돈으로 바꿀 수도 없어요.
   · 모든 캡슐에서 무언가 나와요. 꽝은 없어요.
   · 확률은 이 파일에 적힌 그대로 화면에 공개돼요.

   머신, 확률, 피규어, 경품, 천장을 여기서 바꾸면 화면과 계산에 모두 반영돼요.
   실서비스에서는 고친 뒤 운영 콘솔 → 도구 → "규칙을 서버에 반영"을 눌러 주세요.
   (추첨은 서버가 하기 때문에, 반영하기 전까지는 예전 확률로 뽑혀요)
   ※ 숫자는 제안값이에요. 운영하면서 조정해 주세요.
   ===================================================================== */
window.PLT_PG = {

  name: "플레이 가챠",
  nameEn: "PLAY GACHA",
  tagline: "포인트로 돌리는 온라인 캡슐 머신",

  /* 시즌 — 피규어 구성이 바뀌는 단위예요. 시즌이 바뀌면 id 를 새로 정해 주세요 */
  season: { id: "s1", no: 1, name: "캡슐 타운 친구들", ends: "" },

  /* 1회 가격(플레이 포인트) — ten 은 10번 한꺼번에 돌릴 때 */
  cost: { one: 50, ten: 450 },

  /* 하루 한도 — 포인트로 돌리는 횟수 (무료 뽑기는 세지 않아요) */
  limits: { paidPerDay: 50 },

  /* 등급 — 캡슐 색으로 먼저 알 수 있어요 */
  tiers: [
    { id: "n",  name: "노멀",     en: "NORMAL",     color: "#F2242B" },
    { id: "r",  name: "레어",     en: "RARE",       color: "#063BCC" },
    { id: "sr", name: "슈퍼레어", en: "SUPER RARE", color: "#FFD51C" },
    { id: "s",  name: "시크릿",   en: "SECRET",     color: "#111111" }
  ],

  /* 시즌 1 피규어 16종 — img 는 assets/img/arcade/ch/ 의 파일 이름 (이름은 오락실과 같은 가칭이에요) */
  figures: [
    { id: "flea",       tier: "n",  name: "플리",      img: "flea",       line: "어서 와! 오늘도 한 번 돌리고 갈 거지?" },
    { id: "rabbit",     tier: "n",  name: "토토",      img: "rabbit",     line: "별까지 뛰어오를 거야." },
    { id: "star",       tier: "n",  name: "스타",      img: "star",       line: "오늘의 운, 내가 봐 줄게!" },
    { id: "tanuki",     tier: "n",  name: "너굴",      img: "tanuki",     line: "캡슐은 색깔별로 정리해야지." },
    { id: "octo",       tier: "n",  name: "문문",      img: "octo",       line: "여덟 다리로 박수 칠 준비 끝!" },
    { id: "koi",        tier: "n",  name: "잉코",      img: "koi",        line: "폭포 한 칸 더 올라가 보자." },
    { id: "moonjar",    tier: "n",  name: "달항",      img: "moonjar",    line: "캡슐은 내가 품고 있을게." },
    { id: "daruma",     tier: "n",  name: "다루",      img: "daruma",     line: "넘어져도 다시 일어나면 돼." },
    { id: "fox",        tier: "r",  name: "여울",      img: "fox",        line: "빠른 쪽이 이기는 거야." },
    { id: "tiger",      tier: "r",  name: "호랑",      img: "tiger",      line: "우리 편 모여라!" },
    { id: "cat",        tier: "r",  name: "복냥",      img: "cat",        line: "복 들어가는 캡슐이야." },
    { id: "goblin",     tier: "r",  name: "두리",      img: "goblin",     line: "이상한 확률은 내가 본다." },
    { id: "gachabot",   tier: "sr", name: "가챠봇",    img: "gachabot",   line: "캡슐 타운 1호 기계, 나야." },
    { id: "windbot",    tier: "sr", name: "태엽봇",    img: "windbot",    line: "태엽 감는 중… 딱 지금이야." },
    { id: "flea-cheer", tier: "s",  name: "만세 플리", img: "flea-cheer", line: "시크릿이다! 만세!" },
    { id: "flea-peek",  tier: "s",  name: "빼꼼 플리", img: "flea-peek",  line: "…들켰다." }
  ],

  /* 머신 — table 의 p(확률, %)는 머신마다 더해서 100 이 되게 맞춰 주세요.
     kind "figure" : 그 등급 피규어 중 하나가 같은 확률로 나와요
     kind "points" : 플레이 포인트가 들어 있는 캡슐
     kind "prize"  : 골든 캡슐. 아래 prizes 의 id 와 이어져요
     free      : 하루에 무료로 돌릴 수 있는 횟수 (밤 12시에 다시 채워져요)
     unlock    : "checkin" 이면 오늘 건대 가챠샵에서 체크인한 회원에게만 열려요
     pity      : true 면 아래 천장(pity) 규칙이 적용돼요 */
  machines: [
    { id: "play", name: "플레이 머신", badge: "MAIN", color: "#F2242B", paid: true, pity: true,
      desc: "포인트로 돌리는 기본 머신. 10번 안에 레어 이상이 꼭 하나 나와요.",
      table: [
        { kind: "figure", tier: "n",  p: 42 },
        { kind: "figure", tier: "r",  p: 15 },
        { kind: "figure", tier: "sr", p: 4 },
        { kind: "figure", tier: "s",  p: 0.7 },
        { kind: "points", points: 10,   p: 18 },
        { kind: "points", points: 30,   p: 10 },
        { kind: "points", points: 50,   p: 6 },
        { kind: "points", points: 150,  p: 2.2 },
        { kind: "points", points: 500,  p: 0.5 },
        { kind: "points", points: 2000, p: 0.1 },
        { kind: "prize", prize: "sticker", p: 1 },
        { kind: "prize", prize: "ticket",  p: 0.4 },
        { kind: "prize", prize: "keyring", p: 0.1 }
      ] },
    { id: "daily", name: "데일리 머신", badge: "FREE", color: "#FFD51C", free: 1,
      desc: "하루에 한 번, 무료. 7일을 이어서 돌리면 일곱째 날은 레어 이상이 나와요.",
      table: [
        { kind: "figure", tier: "n",  p: 58 },
        { kind: "figure", tier: "r",  p: 12 },
        { kind: "figure", tier: "sr", p: 2.5 },
        { kind: "figure", tier: "s",  p: 0.3 },
        { kind: "points", points: 10,  p: 17 },
        { kind: "points", points: 30,  p: 8 },
        { kind: "points", points: 100, p: 2 },
        { kind: "points", points: 500, p: 0.2 }
      ] },
    { id: "visit", name: "건대 머신", badge: "VISIT", color: "#063BCC", free: 1, unlock: "checkin",
      desc: "건대 가챠샵에서 체크인한 날에만 열려요. 좋은 캡슐이 훨씬 많이 들어 있어요.",
      table: [
        { kind: "figure", tier: "n",  p: 30 },
        { kind: "figure", tier: "r",  p: 28 },
        { kind: "figure", tier: "sr", p: 10 },
        { kind: "figure", tier: "s",  p: 2 },
        { kind: "points", points: 50,   p: 15 },
        { kind: "points", points: 150,  p: 7 },
        { kind: "points", points: 500,  p: 2.5 },
        { kind: "points", points: 2000, p: 0.5 },
        { kind: "prize", prize: "sticker", p: 3 },
        { kind: "prize", prize: "ticket",  p: 1.7 },
        { kind: "prize", prize: "keyring", p: 0.3 }
      ] }
  ],

  /* 천장 — 플레이 머신에만 적용돼요
     rare   : 레어 이상 피규어가 이 횟수 동안 안 나오면, 그 횟수째에는 레어 이상 피규어가 나와요
     secret : 시크릿이 이 횟수 동안 안 나오면, 그 횟수째에는 시크릿이 나와요 */
  pity: { rare: 10, secret: 100 },

  /* 데일리 머신 연속 도장 — every 일째마다 레어 이상 피규어가 나와요. 하루를 거르면 1일째로 돌아가요 */
  streak: { every: 7 },

  /* 이번 주 픽업 — 등급마다 한 종류가 돌아가며 주인공이 돼요. 그 피규어는 같은 등급 안에서 weight 배 더 잘 나와요.
     (등급이 나올 확률 자체는 그대로예요) 매주 월요일 0시에, 위 figures 에 적힌 순서대로 바뀌어요.
     epoch 는 순서를 세기 시작하는 월요일이에요. weight 를 1 로 두면 픽업이 꺼져요. */
  pickup: { weight: 3, epoch: "2026-12-28" },

  /* 뽑기 마일리지 — 어느 머신이든 캡슐 하나를 돌릴 때마다 1씩 쌓여요. 칸마다 한 번씩 받아요.
     shards: 캡슐 조각 / points: 플레이 포인트 / figure: 그 등급 피규어가 나오는 확정 캡슐 */
  miles: [
    { id: "mile-10",  at: 10,  shards: 3 },
    { id: "mile-30",  at: 30,  points: 100 },
    { id: "mile-60",  at: 60,  shards: 10 },
    { id: "mile-100", at: 100, figure: "sr" },
    { id: "mile-150", at: 150, points: 300 },
    { id: "mile-200", at: 200, figure: "s" }
  ],

  /* 피규어 별 — 같은 피규어가 이만큼 나오면 별이 하나씩 올라가요 (꾸밈용이에요. 보상은 없어요) */
  stars: [1, 3, 6, 10],

  /* 캡슐 조각 — 이미 가진 피규어가 또 나오면 조각으로 바뀌고, 조각을 모으면 없는 피규어를 골라서 받을 수 있어요 */
  shards: {
    name: "캡슐 조각",
    dup:   { n: 1, r: 3,  sr: 10, s: 30 },    // 중복 하나에 받는 조각
    craft: { n: 5, r: 15, sr: 50, s: 150 }    // 피규어 하나를 골라 받을 때 드는 조각
  },

  /* 모으기 보상 — 한 번씩만 받을 수 있어요. tier "all" 은 16종 전부 */
  sets: [
    { id: "set-n",   tier: "n",   title: "노멀 8종 모으기",     points: 300,  badge: "캡슐 입문자" },
    { id: "set-r",   tier: "r",   title: "레어 4종 모으기",     points: 500,  badge: "레어 헌터" },
    { id: "set-sr",  tier: "sr",  title: "슈퍼레어 2종 모으기", points: 700,  badge: "로봇 조종사" },
    { id: "set-all", tier: "all", title: "시즌 1 컴플리트",     points: 2000, badge: "캡슐 타운 명예 주민" }
  ],

  /* 골든 캡슐 경품 — 실물로 받는 경품이에요. 건대 가챠샵에서 수령 코드를 보여 주고 받아요.
     weekly     : 한 주(월요일~일요일)에 나가는 수량. 다 나가면 그 자리는 fallback 포인트로 바뀌어요
     perMember  : 한 사람이 한 주에 받을 수 있는 수량
     sample     : true 면 '예시' 표시가 붙고, 실서비스에서는 당첨되지 않고 fallback 포인트로 나와요.
                  진짜 경품을 준비했다면 sample 줄을 지워 주세요.
     value      : 경품 값(원). 5만 원이 넘으면 제세공과금 안내가 함께 나와요 */
  prizes: [
    { id: "sticker", title: "플레이션 캐릭터 스티커 팩", weekly: 30, perMember: 1, fallback: 150, value: 2000, sample: true,
      body: "열여섯 캐릭터가 모두 들어간 스티커 한 장." },
    { id: "ticket", title: "건대 가챠샵 뽑기 1회권", weekly: 15, perMember: 1, fallback: 150, value: 3000, sample: true,
      body: "매장 기기 한 대를 골라 한 번 돌릴 수 있어요. 계산대에서 수령 코드를 보여 주세요." },
    { id: "keyring", title: "플레이션 캐릭터 키링", weekly: 3, perMember: 1, fallback: 300, value: 6000, sample: true,
      body: "캡슐 모양 아크릴 키링. 어떤 캐릭터가 나올지는 받을 때 알 수 있어요." }
  ],
  prizeRules: {
    pickup: "건대 가챠샵",
    keepDays: 30        // 당첨된 날부터 이 기간 안에 받아 가요
  },

  /* 화면에 그대로 나오는 약속 */
  promises: [
    { title: "포인트로만 돌려요", body: "플레이 포인트는 방문하고 참여해서 받는 보상이에요. 충전하거나 결제해서 돌리는 방법은 없어요." },
    { title: "확률을 모두 공개해요", body: "머신마다 무엇이 몇 퍼센트로 나오는지, 천장이 몇 번인지 그대로 보여 드려요. 추첨은 서버에서 해요." },
    { title: "꽝이 없어요", body: "모든 캡슐에서 피규어, 포인트, 경품 가운데 하나가 나와요. 중복은 조각으로 바뀌어요." },
    { title: "돈으로 바꿀 수 없어요", body: "피규어, 조각, 포인트는 현금이나 상품권으로 바꾸거나 다른 회원에게 보낼 수 없어요." }
  ],

  faq: [
    { q: "플레이 가챠는 돈이 드나요?", a: "아니요. 플레이 포인트로만 돌려요. 포인트는 가입, 출석, 가챠샵 체크인으로 쌓이고 돈으로 살 수 없어요. 데일리 머신은 하루에 한 번 무료예요." },
    { q: "뽑은 피규어는 실제로 받는 건가요?", a: "피규어는 컬렉션에 모으는 디지털 피규어예요. 실물로 받는 것은 골든 캡슐에서 나오는 경품이고, 건대 가챠샵에서 수령 코드를 보여 주고 받아요." },
    { q: "확률은 어디서 보나요?", a: "머신 아래 '확률 보기'를 누르면 종류별 확률과 천장 횟수가 모두 나와요. 화면에 적힌 확률 그대로 서버에서 추첨해요." },
    { q: "같은 피규어가 또 나오면요?", a: "캡슐 조각으로 바뀌어요. 조각을 모으면 아직 없는 피규어를 골라서 받을 수 있어요. 같은 피규어가 여러 번 나오면 그 피규어의 별도 올라가요." },
    { q: "이번 주 픽업이 뭔가요?", a: "등급마다 한 종류씩, 이번 주에 더 잘 나오는 피규어예요. 같은 등급 안에서 다른 피규어보다 3배 잘 나오고, 매주 월요일에 바뀌어요. 등급이 나올 확률은 그대로예요." },
    { q: "뽑기 마일리지는 어떻게 쌓이나요?", a: "어느 머신이든 캡슐 하나를 돌릴 때마다 1씩 쌓여요. 10, 30, 60, 100, 150, 200에 닿으면 조각이나 포인트, 확정 캡슐을 한 번씩 받아요." },
    { q: "건대 머신은 어떻게 여나요?", a: "건대 가챠샵 입구 화면의 QR로 체크인하면 그날 하루 동안 열려요. 한 번 무료로 돌릴 수 있어요." },
    { q: "하루에 몇 번까지 돌릴 수 있나요?", a: "포인트로는 하루 50번까지예요. 데일리 머신과 건대 머신의 무료 뽑기는 따로 세요." },
    { q: "골든 캡슐 경품이 다 나가면요?", a: "경품은 한 주에 준비한 수량만큼 나가요. 수량이 끝났거나 이번 주에 이미 같은 경품을 받았다면 그 자리에서 포인트가 대신 나와요." }
  ]
};
