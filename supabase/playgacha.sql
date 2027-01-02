-- =====================================================================
--  PLAYTION — 플레이 가챠 (포인트로 돌리는 온라인 캡슐 머신) — playgacha.sql
--  schema.sql 을 먼저 적용한 뒤, Supabase SQL Editor 에서 이 파일을 통째로 실행하세요.
--  · 추첨은 모두 서버(이 파일의 함수)가 해요. 화면은 결과만 받아서 보여 줘요.
--  · 포인트는 private.ledger 에서 빼고 넣어요. 돈이 오가는 기능은 없어요.
--  · 골든 캡슐 경품은 private.entries 에 '경품 신청'과 같은 모양으로 쌓여서,
--    운영 콘솔 → 포인트 응모·경품 에서 수령 코드로 전달 처리해요.
--  · 확률·천장·경품 규칙은 data/playgacha.js 가 기준이에요. 운영 콘솔 → 도구 →
--    "규칙을 서버에 반영"을 누르면 서버 규칙이 바뀌어요. 그 전에는 이 파일 아래쪽의 기본 규칙을 써요.
--  다시 실행해도 안전하도록 if not exists / or replace 로 적었습니다.
--  (schema.sql 을 다시 실행했다면 이 파일도 다시 실행해 주세요. 표와 기록은 그대로 남아요)
-- =====================================================================

-- ---------------------------------------------------------------------
--  표
-- ---------------------------------------------------------------------
create table if not exists private.play_state (
  member_id uuid primary key references private.members (id) on delete cascade,
  shards int not null default 0,        -- 캡슐 조각
  pity_r int not null default 0,        -- 레어 이상이 안 나온 횟수 (플레이 머신)
  pity_s int not null default 0,        -- 시크릿이 안 나온 횟수 (플레이 머신)
  streak int not null default 0,        -- 데일리 머신 연속 일수
  last_daily date,                      -- 데일리 머신을 마지막으로 돌린 날
  visit_day date,                       -- 건대 머신을 마지막으로 돌린 날
  paid_day date, paid_count int not null default 0,   -- 오늘 포인트로 돌린 횟수
  updated_at timestamptz not null default now()
);
alter table private.play_state add column if not exists total int not null default 0;   -- 지금까지 돌린 캡슐 수 (뽑기 마일리지)
create table if not exists private.play_figures (
  member_id uuid not null references private.members (id) on delete cascade,
  figure_id text not null, qty int not null default 1, first_at timestamptz not null default now(),
  primary key (member_id, figure_id)
);
create table if not exists private.play_draws (
  id bigint generated always as identity primary key,
  member_id uuid not null references private.members (id) on delete cascade,
  at timestamptz not null default now(),
  machine text not null, kind text not null, ref text not null default '', tier text not null default '',
  points int not null default 0, flags text not null default ''
);
create index if not exists play_draws_member on private.play_draws (member_id, at desc);
create index if not exists play_draws_at on private.play_draws (at desc);
create table if not exists private.play_claims (
  member_id uuid not null references private.members (id) on delete cascade,
  set_id text not null, at timestamptz not null default now(),
  primary key (member_id, set_id)
);
do $$ declare t text; begin
  foreach t in array array['play_state', 'play_figures', 'play_draws', 'play_claims'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
--  기본 규칙 (data/playgacha.js 를 그대로 옮긴 것 — tools/playgacha/build.mjs 가 다시 만들어요)
-- ---------------------------------------------------------------------
-- >>> playgacha-config
insert into private.config (key, value) values ('playgacha', $pg${"name":"플레이 가챠","season":{"id":"s1","no":1,"name":"캡슐 타운 친구들","ends":""},"cost":{"one":50,"ten":450},"limits":{"paidPerDay":50},"pity":{"rare":10,"secret":100},"streak":{"every":7},"pickup":{"weight":3,"epoch":"2026-12-28"},"miles":[{"id":"mile-10","at":10,"shards":3},{"id":"mile-30","at":30,"points":100},{"id":"mile-60","at":60,"shards":10},{"id":"mile-100","at":100,"figure":"sr"},{"id":"mile-150","at":150,"points":300},{"id":"mile-200","at":200,"figure":"s"}],"shards":{"name":"캡슐 조각","dup":{"n":1,"r":3,"sr":10,"s":30},"craft":{"n":5,"r":15,"sr":50,"s":150}},"prizeRules":{"pickup":"건대 가챠샵","keepDays":30},"figures":[{"id":"flea","tier":"n","name":"플리"},{"id":"rabbit","tier":"n","name":"토토"},{"id":"star","tier":"n","name":"스타"},{"id":"tanuki","tier":"n","name":"너굴"},{"id":"octo","tier":"n","name":"문문"},{"id":"koi","tier":"n","name":"잉코"},{"id":"moonjar","tier":"n","name":"달항"},{"id":"daruma","tier":"n","name":"다루"},{"id":"fox","tier":"r","name":"여울"},{"id":"tiger","tier":"r","name":"호랑"},{"id":"cat","tier":"r","name":"복냥"},{"id":"goblin","tier":"r","name":"두리"},{"id":"gachabot","tier":"sr","name":"가챠봇"},{"id":"windbot","tier":"sr","name":"태엽봇"},{"id":"flea-cheer","tier":"s","name":"만세 플리"},{"id":"flea-peek","tier":"s","name":"빼꼼 플리"}],"machines":[{"id":"play","name":"플레이 머신","paid":true,"pity":true,"free":0,"unlock":"","table":[{"kind":"figure","tier":"n","p":42},{"kind":"figure","tier":"r","p":15},{"kind":"figure","tier":"sr","p":4},{"kind":"figure","tier":"s","p":0.7},{"kind":"points","points":10,"p":18},{"kind":"points","points":30,"p":10},{"kind":"points","points":50,"p":6},{"kind":"points","points":150,"p":2.2},{"kind":"points","points":500,"p":0.5},{"kind":"points","points":2000,"p":0.1},{"kind":"prize","prize":"sticker","p":1},{"kind":"prize","prize":"ticket","p":0.4},{"kind":"prize","prize":"keyring","p":0.1}]},{"id":"daily","name":"데일리 머신","paid":false,"pity":false,"free":1,"unlock":"","table":[{"kind":"figure","tier":"n","p":58},{"kind":"figure","tier":"r","p":12},{"kind":"figure","tier":"sr","p":2.5},{"kind":"figure","tier":"s","p":0.3},{"kind":"points","points":10,"p":17},{"kind":"points","points":30,"p":8},{"kind":"points","points":100,"p":2},{"kind":"points","points":500,"p":0.2}]},{"id":"visit","name":"건대 머신","paid":false,"pity":false,"free":1,"unlock":"checkin","table":[{"kind":"figure","tier":"n","p":30},{"kind":"figure","tier":"r","p":28},{"kind":"figure","tier":"sr","p":10},{"kind":"figure","tier":"s","p":2},{"kind":"points","points":50,"p":15},{"kind":"points","points":150,"p":7},{"kind":"points","points":500,"p":2.5},{"kind":"points","points":2000,"p":0.5},{"kind":"prize","prize":"sticker","p":3},{"kind":"prize","prize":"ticket","p":1.7},{"kind":"prize","prize":"keyring","p":0.3}]}],"sets":[{"id":"set-n","tier":"n","title":"노멀 8종 모으기","points":300},{"id":"set-r","tier":"r","title":"레어 4종 모으기","points":500},{"id":"set-sr","tier":"sr","title":"슈퍼레어 2종 모으기","points":700},{"id":"set-all","tier":"all","title":"시즌 1 컴플리트","points":2000}],"prizes":[{"id":"sticker","title":"플레이션 캐릭터 스티커 팩","weekly":30,"perMember":1,"fallback":150,"value":2000,"sample":true},{"id":"ticket","title":"건대 가챠샵 뽑기 1회권","weekly":15,"perMember":1,"fallback":150,"value":3000,"sample":true},{"id":"keyring","title":"플레이션 캐릭터 키링","weekly":3,"perMember":1,"fallback":300,"value":6000,"sample":true}]}$pg$::jsonb)
  on conflict (key) do update set value = excluded.value, updated_at = now();
-- <<< playgacha-config

-- ---------------------------------------------------------------------
--  내부 도구
-- ---------------------------------------------------------------------
-- 규칙: 운영 콘솔에서 반영한 규칙이 있으면 그것을, 없으면 위의 기본 규칙을 써요
create or replace function private.play_cfg() returns jsonb language sql stable as $$
  select coalesce(private.rules() -> 'playgacha', (select value from private.config where key = 'playgacha'), '{}'::jsonb)
$$;
-- 이번 주 월요일 0시 (한국 시간)
create or replace function private.play_week() returns timestamptz language sql stable as $$
  select date_trunc('week', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
$$;
create or replace function private.play_mask(nick text) returns text language sql immutable as $$
  select case when coalesce(nick, '') = '' then '회원' else left(nick, 1) || repeat('*', greatest(1, least(3, char_length(nick) - 1))) end
$$;
-- 확률표에서 한 줄 고르기 (p 를 가중치로)
create or replace function private.play_pick(p_rows jsonb) returns jsonb language plpgsql volatile as $$
declare total numeric; x numeric; acc numeric := 0; r jsonb; last_r jsonb;
begin
  select coalesce(sum((e ->> 'p')::numeric), 0) into total from jsonb_array_elements(p_rows) e;
  x := random()::numeric * total;
  for r in select e.value from jsonb_array_elements(p_rows) with ordinality as e(value, ord) order by e.ord loop
    acc := acc + (r ->> 'p')::numeric; last_r := r;
    if x < acc then return r; end if;
  end loop;
  return last_r;
end $$;

-- 이번 주 픽업: 등급마다 figures 에 적힌 순서대로 한 종류 (assets/js/playgacha-db.js 의 pickupNow 와 같은 계산)
create or replace function private.play_pickup(c jsonb) returns jsonb language sql stable as $$
  with w as (select coalesce((c -> 'pickup' ->> 'weight')::numeric, 1) as weight,
                    greatest(0, (private.today() - coalesce((c -> 'pickup' ->> 'epoch')::date, private.today())) / 7) as idx),
  f as (select e.value ->> 'id' as id, e.value ->> 'tier' as tier,
               row_number() over (partition by e.value ->> 'tier' order by e.ord) - 1 as pos,
               count(*) over (partition by e.value ->> 'tier') as n
        from jsonb_array_elements(coalesce(c -> 'figures', '[]'::jsonb)) with ordinality as e(value, ord))
  select coalesce(jsonb_object_agg(f.tier, f.id), '{}'::jsonb) from f, w where w.weight > 1 and f.n > 1 and f.pos = w.idx % f.n
$$;
-- 그 등급 피규어 하나를 주기 (이번 주 픽업은 weight 배 — assets/js/playgacha-db.js 의 grant 와 같아요)
-- 중복으로 생긴 조각 수는 돌려주는 값의 shards 에 담고, 조각을 더하는 일은 부른 쪽에서 해요
create or replace function private.play_grant(u uuid, c jsonb, p_tier text) returns jsonb language plpgsql volatile as $$
declare pk text := private.play_pickup(c) ->> p_tier; w numeric := greatest(1, coalesce((c -> 'pickup' ->> 'weight')::numeric, 1)); f jsonb; had boolean; sh int; q int;
begin
  select x into f from jsonb_array_elements(coalesce(c -> 'figures', '[]'::jsonb)) x where x ->> 'tier' = p_tier
    order by -ln(1 - random()) / (case when x ->> 'id' = pk then w else 1 end) limit 1;
  if f is null then perform private.fail('피규어 구성을 확인해 주세요.'); end if;
  had := exists (select 1 from private.play_figures g where g.member_id = u and g.figure_id = f ->> 'id');
  sh := case when had then coalesce((c -> 'shards' -> 'dup' ->> p_tier)::int, 0) else 0 end;
  insert into private.play_figures as g (member_id, figure_id) values (u, f ->> 'id')
    on conflict (member_id, figure_id) do update set qty = g.qty + 1 returning g.qty into q;
  return jsonb_build_object('kind', 'figure', 'id', f ->> 'id', 'tier', p_tier, 'isNew', not had, 'shards', sh, 'qty', q, 'pick', coalesce(f ->> 'id' = pk, false));
end $$;

-- 화면에 보내는 상태 (u 가 없으면 남은 경품 수량과 최근 당첨만)
create or replace function private.play_state_json(u uuid) returns jsonb language plpgsql stable as $$
declare c jsonb := private.play_cfg(); st private.play_state; t date := private.today(); wk timestamptz := private.play_week();
  v_owned jsonb := '{}'::jsonb; v_claims jsonb := '[]'::jsonb; v_stock jsonb; v_mine jsonb := '{}'::jsonb; v_recent jsonb; v_hist jsonb := '[]'::jsonb;
  v_checked boolean := false; v_pts int := 0; cap int; v_nick text := ''; v_fame jsonb;
begin
  cap := coalesce((c -> 'limits' ->> 'paidPerDay')::int, 50);
  select jsonb_build_object('count', (select count(*) from private.play_claims where set_id = 'set-all'),
      'list', coalesce((select jsonb_agg(jsonb_build_object('nick', private.play_mask(m.nick), 'at', private.ts(q.at)) order by q.at)
                        from (select * from private.play_claims cl where cl.set_id = 'set-all' order by cl.at limit 10) q join private.members m on m.id = q.member_id), '[]'::jsonb))
    into v_fame;
  select coalesce(jsonb_object_agg(p ->> 'id', greatest(0, coalesce((p ->> 'weekly')::int, 0)
      - (select count(*) from private.entries e where e.reward_id = 'pg:' || (p ->> 'id') and e.status <> 'cancelled' and e.at >= wk)::int)), '{}'::jsonb)
    into v_stock from jsonb_array_elements(coalesce(c -> 'prizes', '[]'::jsonb)) p;
  select coalesce(jsonb_agg(jsonb_build_object('nick', private.play_mask(m.nick), 'at', private.ts(d.at), 'machine', d.machine, 'kind', d.kind, 'ref', d.ref, 'tier', d.tier, 'points', d.points) order by d.at desc), '[]'::jsonb)
    into v_recent
    from (select * from private.play_draws x where x.at > now() - interval '14 days' and x.machine <> 'craft'
            and (x.kind = 'prize' or (x.kind = 'figure' and x.tier in ('sr', 's')) or (x.kind = 'points' and x.points >= 500))
          order by x.at desc limit 12) d
    join private.members m on m.id = d.member_id;
  if u is null then
    return jsonb_build_object('backend', 'live', 'member', false, 'points', 0, 'shards', 0, 'pity', jsonb_build_object('r', 0, 's', 0), 'streak', 0, 'streakToday', false,
      'free', jsonb_build_object('daily', true, 'visit', false), 'visitUnlocked', false, 'paidLeft', cap,
      'total', 0, 'pickup', private.play_pickup(c), 'fame', v_fame,
      'owned', v_owned, 'claims', v_claims, 'stock', v_stock, 'myPrizeWeek', v_mine, 'recent', v_recent, 'history', v_hist);
  end if;
  select * into st from private.play_state where member_id = u;
  select nick into v_nick from private.members where id = u;
  select coalesce(sum(lg.points), 0) into v_pts from private.ledger lg where lg.member_id = u;
  v_checked := exists (select 1 from private.checkins ck where ck.member_id = u and ck.day = t);
  select coalesce(jsonb_object_agg(g.figure_id, g.qty), '{}'::jsonb) into v_owned from private.play_figures g where g.member_id = u;
  select coalesce(jsonb_agg(cl.set_id order by cl.at), '[]'::jsonb) into v_claims from private.play_claims cl where cl.member_id = u;
  select coalesce(jsonb_object_agg(p ->> 'id', (select count(*) from private.entries e where e.member_id = u and e.reward_id = 'pg:' || (p ->> 'id') and e.status <> 'cancelled' and e.at >= wk)::int), '{}'::jsonb)
    into v_mine from jsonb_array_elements(coalesce(c -> 'prizes', '[]'::jsonb)) p;
  select coalesce(jsonb_agg(jsonb_build_object('at', private.ts(d.at), 'machine', d.machine, 'kind', d.kind, 'ref', d.ref, 'tier', d.tier, 'points', d.points, 'flags', d.flags) order by d.at desc, d.id desc), '[]'::jsonb)
    into v_hist from (select * from private.play_draws x where x.member_id = u order by x.at desc, x.id desc limit 40) d;
  return jsonb_build_object('backend', 'live', 'member', true, 'nick', coalesce(v_nick, ''), 'points', v_pts, 'shards', coalesce(st.shards, 0),
    'pity', jsonb_build_object('r', coalesce(st.pity_r, 0), 's', coalesce(st.pity_s, 0)),
    'streak', case when st.last_daily in (t, t - 1) then st.streak else 0 end, 'streakToday', coalesce(st.last_daily = t, false),
    'free', jsonb_build_object('daily', st.last_daily is distinct from t, 'visit', v_checked and st.visit_day is distinct from t), 'visitUnlocked', v_checked,
    'paidLeft', greatest(0, cap - case when st.paid_day = t then st.paid_count else 0 end),
    'total', coalesce(st.total, 0), 'pickup', private.play_pickup(c), 'fame', v_fame,
    'owned', v_owned, 'claims', v_claims, 'stock', v_stock, 'myPrizeWeek', v_mine, 'recent', v_recent, 'history', v_hist);
end $$;

-- ---------------------------------------------------------------------
--  화면이 부르는 함수
-- ---------------------------------------------------------------------
-- 지금 상태 (로그인 전에도 남은 경품 수량과 최근 당첨은 볼 수 있어요)
create or replace function public.plt_pg_state() returns jsonb language plpgsql security definer set search_path = private, public, pg_temp as $$
declare u uuid := auth.uid();
begin
  if u is not null and not exists (select 1 from private.members where id = u) then u := null; end if;
  return private.play_state_json(u);
end $$;

-- 돌리기 — p_count 는 1 또는 10 (10 은 포인트로 돌리는 머신만)
-- 추첨 순서는 assets/js/playgacha-db.js 의 roll() 과 같아요.
create or replace function public.plt_pg_draw(p_machine text, p_count int default 1) returns jsonb language plpgsql security definer set search_path = private, public, pg_temp as $$
declare u uuid := private.need(); c jsonb := private.play_cfg(); m jsonb; st private.play_state; t date := private.today(); wk timestamptz := private.play_week();
  n int; cost int := 0; cap int; used int; pts int; paid boolean; use_pity boolean; streak_hit boolean := false; every int;
  i int; rw jsonb; forced text; rare_up jsonb; secret jsonb; res jsonb := '[]'::jsonb; o jsonb; f jsonb; had boolean; sh int; pz jsonb;
  won int := 0; v_code text; out_n int; mine_n int; hit_r boolean; hit_s boolean; pr int; ps int; v_tier text; cname text;
begin
  if c -> 'machines' is null then perform private.fail('플레이 가챠는 아직 준비 중이에요.'); end if;
  select x into m from jsonb_array_elements(c -> 'machines') x where x ->> 'id' = p_machine limit 1;
  if m is null then perform private.fail('머신을 다시 골라 주세요.'); end if;
  perform pg_advisory_xact_lock(hashtext('pg:' || u::text));
  insert into private.play_state (member_id) values (u) on conflict (member_id) do nothing;
  select * into st from private.play_state where member_id = u for update;
  paid := coalesce((m ->> 'paid')::boolean, false);
  use_pity := coalesce((m ->> 'pity')::boolean, false);
  n := case when paid and p_count = 10 then 10 else 1 end;
  cname := coalesce(c ->> 'name', '플레이 가챠');
  if paid then
    cost := case when n = 10 then coalesce((c -> 'cost' ->> 'ten')::int, 450) else coalesce((c -> 'cost' ->> 'one')::int, 50) end;
    cap := coalesce((c -> 'limits' ->> 'paidPerDay')::int, 50);
    used := case when st.paid_day = t then st.paid_count else 0 end;
    if used + n > cap then
      perform private.fail(case when used >= cap then '오늘은 ' || cap || '번을 모두 돌렸어요. 내일 또 만나요.' else '오늘은 ' || (cap - used) || '번 더 돌릴 수 있어요.' end);
    end if;
    select coalesce(sum(lg.points), 0) into pts from private.ledger lg where lg.member_id = u;
    if pts < cost then perform private.fail('포인트가 ' || private.pt(cost - pts) || ' 모자라요.'); end if;
  elsif m ->> 'unlock' = 'checkin' then
    if not exists (select 1 from private.checkins ck where ck.member_id = u and ck.day = t) then perform private.fail('오늘 건대 가챠샵에서 체크인하면 열려요.'); end if;
    if st.visit_day = t then perform private.fail('오늘 건대 머신은 이미 돌렸어요.'); end if;
  else
    if st.last_daily = t then perform private.fail('오늘 무료 뽑기는 이미 했어요. 내일 또 만나요.'); end if;
    st.streak := case when st.last_daily = t - 1 then st.streak + 1 else 1 end;
    every := coalesce((c -> 'streak' ->> 'every')::int, 0);
    streak_hit := every > 0 and st.streak % every = 0;
  end if;

  select coalesce(jsonb_agg(e.value order by e.ord), '[]'::jsonb) into rare_up from jsonb_array_elements(m -> 'table') with ordinality as e(value, ord) where e.value ->> 'kind' = 'figure' and e.value ->> 'tier' <> 'n';
  select e.value into secret from jsonb_array_elements(m -> 'table') with ordinality as e(value, ord) where e.value ->> 'kind' = 'figure' and e.value ->> 'tier' = 's' order by e.ord limit 1;
  pr := coalesce((c -> 'pity' ->> 'rare')::int, 0); ps := coalesce((c -> 'pity' ->> 'secret')::int, 0);

  for i in 1..n loop
    forced := '';
    if use_pity and ps > 0 and st.pity_s + 1 >= ps and secret is not null then rw := secret; forced := 'secret';
    elsif use_pity and pr > 0 and st.pity_r + 1 >= pr and jsonb_array_length(rare_up) > 0 then rw := private.play_pick(rare_up); forced := 'rare';
    elsif streak_hit and jsonb_array_length(rare_up) > 0 then rw := private.play_pick(rare_up); forced := 'streak';
    else rw := private.play_pick(m -> 'table'); end if;

    if rw ->> 'kind' = 'figure' then
      o := private.play_grant(u, c, rw ->> 'tier');
      st.shards := st.shards + (o ->> 'shards')::int;
    elsif rw ->> 'kind' = 'points' then
      o := jsonb_build_object('kind', 'points', 'points', coalesce((rw ->> 'points')::int, 0));
    else
      select x into pz from jsonb_array_elements(coalesce(c -> 'prizes', '[]'::jsonb)) x where x ->> 'id' = rw ->> 'prize' limit 1;
      o := null;
      -- '예시' 경품은 실서비스에서 나가지 않아요. 수량이 끝났거나 이번 주에 이미 받았으면 포인트로 바뀌어요
      if pz is not null and not coalesce((pz ->> 'sample')::boolean, false) then
        perform pg_advisory_xact_lock(hashtext('pg:prize'));
        select count(*) into out_n from private.entries e where e.reward_id = 'pg:' || (pz ->> 'id') and e.status <> 'cancelled' and e.at >= wk;
        select count(*) into mine_n from private.entries e where e.member_id = u and e.reward_id = 'pg:' || (pz ->> 'id') and e.status <> 'cancelled' and e.at >= wk;
        if out_n < coalesce((pz ->> 'weekly')::int, 0) and mine_n < coalesce((pz ->> 'perMember')::int, 1) then
          v_code := private.code('', 6);
          insert into private.entries (member_id, reward_id, kind, title, qty, cost, status, code)
            values (u, 'pg:' || (pz ->> 'id'), 'prize', left('[' || cname || '] ' || coalesce(pz ->> 'title', ''), 80), 1, 0, 'ready', v_code);
          perform private.note(u, '골든 캡슐이 나왔어요', coalesce(pz ->> 'title', '') || ' · 수령 코드 ' || v_code, 'pass/wallet#mine');
          o := jsonb_build_object('kind', 'prize', 'id', pz ->> 'id', 'title', pz ->> 'title', 'code', v_code, 'sample', false);
        end if;
      end if;
      if o is null then o := jsonb_build_object('kind', 'points', 'points', coalesce((pz ->> 'fallback')::int, 100), 'fallback', rw ->> 'prize'); end if;
    end if;

    if forced <> '' then o := o || jsonb_build_object('forced', forced); end if;
    if use_pity then
      hit_r := coalesce(o ->> 'kind' = 'figure' and o ->> 'tier' <> 'n', false);
      hit_s := coalesce(o ->> 'kind' = 'figure' and o ->> 'tier' = 's', false);
      st.pity_r := case when hit_r then 0 else st.pity_r + 1 end;
      st.pity_s := case when hit_s then 0 else st.pity_s + 1 end;
    end if;
    if o ->> 'kind' = 'points' then won := won + (o ->> 'points')::int; end if;
    insert into private.play_draws (member_id, machine, kind, ref, tier, points, flags)
      values (u, p_machine, o ->> 'kind', coalesce(o ->> 'id', o ->> 'fallback', ''), coalesce(o ->> 'tier', ''), coalesce((o ->> 'points')::int, 0),
        trim(forced || case when o ->> 'kind' = 'figure' and not (o ->> 'isNew')::boolean then ' dup' else '' end));
    res := res || jsonb_build_array(o);
  end loop;

  if cost > 0 then perform private.ledger_add(u, 'use', cname || ' · ' || coalesce(m ->> 'name', '') || case when n > 1 then ' ×' || n else '' end, -cost); end if;
  if won > 0 then perform private.ledger_add(u, 'gacha', cname || ' · 포인트 캡슐', won); end if;
  st.total := coalesce(st.total, 0) + n;
  if paid then st.paid_count := (case when st.paid_day = t then st.paid_count else 0 end) + n; st.paid_day := t;
  elsif m ->> 'unlock' = 'checkin' then st.visit_day := t;
  else st.last_daily := t; end if;
  update private.play_state set shards = st.shards, pity_r = st.pity_r, pity_s = st.pity_s, streak = st.streak, last_daily = st.last_daily,
    visit_day = st.visit_day, paid_day = st.paid_day, paid_count = st.paid_count, total = st.total, updated_at = now() where member_id = u;
  return jsonb_build_object('results', res, 'state', private.play_state_json(u));
end $$;

-- 조각으로 없는 피규어 받기
create or replace function public.plt_pg_craft(p_figure text) returns jsonb language plpgsql security definer set search_path = private, public, pg_temp as $$
declare u uuid := private.need(); c jsonb := private.play_cfg(); f jsonb; need_n int; st private.play_state;
begin
  select x into f from jsonb_array_elements(coalesce(c -> 'figures', '[]'::jsonb)) x where x ->> 'id' = p_figure limit 1;
  if f is null then perform private.fail('피규어를 다시 골라 주세요.'); end if;
  perform pg_advisory_xact_lock(hashtext('pg:' || u::text));
  insert into private.play_state (member_id) values (u) on conflict (member_id) do nothing;
  select * into st from private.play_state where member_id = u for update;
  if exists (select 1 from private.play_figures g where g.member_id = u and g.figure_id = p_figure) then perform private.fail('이미 가지고 있는 피규어예요.'); end if;
  need_n := coalesce((c -> 'shards' -> 'craft' ->> (f ->> 'tier'))::int, 0);
  if need_n <= 0 then perform private.fail('조각으로 받을 수 없는 피규어예요.'); end if;
  if st.shards < need_n then perform private.fail('조각이 ' || (need_n - st.shards) || '개 모자라요.'); end if;
  update private.play_state set shards = shards - need_n, updated_at = now() where member_id = u;
  insert into private.play_figures (member_id, figure_id) values (u, p_figure);
  insert into private.play_draws (member_id, machine, kind, ref, tier, points, flags) values (u, 'craft', 'figure', p_figure, f ->> 'tier', 0, 'craft');
  return jsonb_build_object('figure', p_figure, 'state', private.play_state_json(u));
end $$;

-- 모으기 보상 · 뽑기 마일리지 받기 (둘 다 한 번씩)
create or replace function public.plt_pg_claim(p_set text) returns jsonb language plpgsql security definer set search_path = private, public, pg_temp as $$
declare u uuid := private.need(); c jsonb := private.play_cfg(); s jsonb; mi jsonb; st private.play_state; total int; miss int; pts int := 0; sh int := 0; dup int := 0;
  cname text; o jsonb; res jsonb := '[]'::jsonb;
begin
  select x into s from jsonb_array_elements(coalesce(c -> 'sets', '[]'::jsonb)) x where x ->> 'id' = p_set limit 1;
  select x into mi from jsonb_array_elements(coalesce(c -> 'miles', '[]'::jsonb)) x where x ->> 'id' = p_set limit 1;
  if s is null and mi is null then perform private.fail('보상을 다시 골라 주세요.'); end if;
  perform pg_advisory_xact_lock(hashtext('pg:' || u::text));
  insert into private.play_state (member_id) values (u) on conflict (member_id) do nothing;
  select * into st from private.play_state where member_id = u for update;
  if exists (select 1 from private.play_claims cl where cl.member_id = u and cl.set_id = p_set) then perform private.fail('이미 받은 보상이에요.'); end if;
  cname := coalesce(c ->> 'name', '플레이 가챠');
  if s is not null then
    select count(*), count(*) filter (where not exists (select 1 from private.play_figures g where g.member_id = u and g.figure_id = fg ->> 'id'))
      into total, miss from jsonb_array_elements(coalesce(c -> 'figures', '[]'::jsonb)) fg where s ->> 'tier' = 'all' or fg ->> 'tier' = s ->> 'tier';
    if total = 0 or miss > 0 then perform private.fail('아직 다 모으지 못했어요.'); end if;
    pts := coalesce((s ->> 'points')::int, 0);
    if pts > 0 then perform private.ledger_add(u, 'gacha', cname || ' · ' || coalesce(s ->> 'title', ''), pts); end if;
    perform private.note(u, '모으기 보상을 받았어요', coalesce(s ->> 'title', '') || case when pts > 0 then ' · ' || private.pt(pts) else '' end, 'gacha/play#dex');
  else
    if coalesce(st.total, 0) < (mi ->> 'at')::int then perform private.fail('아직 ' || ((mi ->> 'at')::int - coalesce(st.total, 0)) || '번 더 돌려야 해요.'); end if;
    pts := coalesce((mi ->> 'points')::int, 0); sh := coalesce((mi ->> 'shards')::int, 0);
    if mi ->> 'figure' is not null then
      o := private.play_grant(u, c, mi ->> 'figure') || jsonb_build_object('forced', 'mile');
      dup := (o ->> 'shards')::int;
      insert into private.play_draws (member_id, machine, kind, ref, tier, points, flags)
        values (u, 'mile', 'figure', o ->> 'id', o ->> 'tier', 0, trim('mile' || case when not (o ->> 'isNew')::boolean then ' dup' else '' end));
      res := jsonb_build_array(o);
    end if;
    if sh + dup > 0 then update private.play_state set shards = shards + sh + dup, updated_at = now() where member_id = u; end if;
    if pts > 0 then perform private.ledger_add(u, 'gacha', cname || ' · 마일리지 ' || (mi ->> 'at') || '번', pts); end if;
  end if;
  insert into private.play_claims (member_id, set_id) values (u, p_set);
  return jsonb_build_object('set', p_set, 'points', pts, 'shards', sh, 'results', res, 'state', private.play_state_json(u));
end $$;

-- 운영 콘솔 — 최근 14일 숫자와 실제로 나온 비율
create or replace function public.plt_pg_admin_stats() returns jsonb language plpgsql security definer set search_path = private, public, pg_temp as $$
declare c jsonb := private.play_cfg(); wk timestamptz := private.play_week(); v_days jsonb; v_mix jsonb; v_prizes jsonb; v_tot jsonb;
begin
  perform private.need_staff();
  select coalesce(jsonb_agg(jsonb_build_object('date', d.day, 'draws', coalesce(x.draws, 0), 'paid', coalesce(x.paid, 0), 'free', coalesce(x.free, 0), 'members', coalesce(x.members, 0)) order by d.day), '[]'::jsonb) into v_days
    from (select (private.today() - g)::date as day from generate_series(0, 13) g) d
    left join (select (at at time zone 'Asia/Seoul')::date as day, count(*) as draws, count(*) filter (where machine = 'play') as paid,
                 count(*) filter (where machine in ('daily', 'visit')) as free, count(distinct member_id) as members
               from private.play_draws where machine not in ('craft', 'mile') and at > now() - interval '15 days' group by 1) x on x.day = d.day;
  select coalesce(jsonb_agg(jsonb_build_object('machine', machine, 'kind', kind, 'tier', tier, 'points', points, 'ref', ref, 'n', n)), '[]'::jsonb) into v_mix
    from (select machine, kind, tier, points, case when kind = 'figure' then '' else ref end as ref, count(*) as n from private.play_draws
          where machine not in ('craft', 'mile') and at > now() - interval '30 days' group by 1, 2, 3, 4, 5) q;
  select coalesce(jsonb_agg(jsonb_build_object('id', p ->> 'id', 'title', p ->> 'title', 'weekly', coalesce((p ->> 'weekly')::int, 0), 'sample', coalesce((p ->> 'sample')::boolean, false),
      'week', (select count(*) from private.entries e where e.reward_id = 'pg:' || (p ->> 'id') and e.status <> 'cancelled' and e.at >= wk),
      'waiting', (select count(*) from private.entries e where e.reward_id = 'pg:' || (p ->> 'id') and e.status = 'ready'),
      'total', (select count(*) from private.entries e where e.reward_id = 'pg:' || (p ->> 'id') and e.status <> 'cancelled'))), '[]'::jsonb)
    into v_prizes from jsonb_array_elements(coalesce(c -> 'prizes', '[]'::jsonb)) p;
  select jsonb_build_object(
      'members', (select count(*) from private.play_state),
      'draws', (select count(*) from private.play_draws where machine not in ('craft', 'mile')),
      'spent', (select coalesce(-sum(points), 0) from private.ledger where type = 'use' and memo like (coalesce(c ->> 'name', '플레이 가챠') || ' · %')),
      'won', (select coalesce(sum(points), 0) from private.ledger where type = 'gacha'),
      'complete', (select count(*) from private.play_claims where set_id = 'set-all')) into v_tot;
  return jsonb_build_object('days', v_days, 'mix', v_mix, 'prizes', v_prizes, 'total', v_tot);
end $$;

-- ---------------------------------------------------------------------
--  권한: plt_pg_ 함수만 열어 둡니다
-- ---------------------------------------------------------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'plt\_pg\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname like 'play\_%' loop
    execute format('revoke all on function %s from public', f.sig);
  end loop;
end $$;
notify pgrst, 'reload schema';
