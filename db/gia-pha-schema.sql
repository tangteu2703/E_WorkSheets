-- ============================================================
--  GIA PHẢ ĐẠI GIA ĐÌNH — Supabase schema
--  Chạy toàn bộ file này trong Supabase → SQL Editor (chạy lại nhiều lần vẫn an toàn).
--  Project: https://gapskgtvhqwrfgmelhgc.supabase.co  (dùng chung với E-WorkSheet, tiền tố gp_)
--
--  Mô hình dữ liệu:
--    gp_persons  : mỗi người một dòng (cả người trong họ lẫn dâu/rể)
--    gp_unions   : một cặp vợ chồng (hoặc một người làm cha/mẹ đơn thân)
--                  → con trỏ về cặp sinh ra mình qua gp_persons.parent_union_id
--                  → một người có nhiều vợ/chồng = nhiều dòng gp_unions
--    gp_events   : mốc dòng thời gian (cưới hỏi, giỗ họ, xây nhà thờ…)
--    gp_event_people : ai có mặt trong mốc đó
--    gp_photos   : ảnh (lưu file ở Supabase Storage, ở đây chỉ giữ URL)
--                  gắn với một mốc (event_id) hoặc album của một người (person_id)
--    gp_settings : cấu hình trang (tiêu đề, ảnh bìa…)
-- ============================================================

create extension if not exists pgcrypto;   -- gen_random_uuid()

-- ------------------------------------------------------------
--  1. Người
-- ------------------------------------------------------------
create table if not exists public.gp_persons (
  id                 uuid primary key default gen_random_uuid(),
  full_name          text not null,
  other_names        text,                       -- tên húy, tên tự, tên thường gọi
  gender             text not null default 'male' check (gender in ('male','female')),
  is_inlaw           boolean not null default false,  -- dâu / rể (không cùng huyết thống)
  birth_order        smallint,                   -- thứ mấy trong nhà (1 = cả/trưởng)
  role_label         text,                       -- vai vế hiển thị; để trống thì tự tính

  parent_union_id    uuid,                       -- con của cặp vợ chồng nào (FK thêm ở dưới)

  birth_year         smallint,                   -- tự điền từ birth_date; chỉ biết năm thì ghi năm
  birth_date         date,                       -- ngày sinh dương lịch (âm lịch được quy đổi khi nhập)
  is_deceased        boolean not null default false,  -- tự bật khi có ngày mất
  death_year         smallint,
  death_date         date,                       -- ngày mất dương lịch
  death_lunar_day    smallint check (death_lunar_day between 1 and 30),    -- ngày mất âm lịch = ngày giỗ
  death_lunar_month  smallint check (death_lunar_month between 1 and 12),
  -- tuổi / hưởng thọ không lưu: tính = ngày mất − ngày sinh

  hometown           text,                       -- quê quán
  residence          text,                       -- nơi ở hiện nay
  occupation         text,                       -- nghề nghiệp / chức vụ
  phone              text,
  biography          text,                       -- tiểu sử (văn bản dài, xuống dòng tự do)

  avatar_url         text,                       -- ảnh chân dung (URL Supabase Storage)
  avatar_key         text,                       -- key trong bucket để xoá file

  branch_name        text,                       -- chỉ dùng cho người đời 2: tên chi
  branch_color       text,                       -- màu chi, vd '#a63d2a'

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ------------------------------------------------------------
--  2. Hôn nhân / cặp cha mẹ
-- ------------------------------------------------------------
create table if not exists public.gp_unions (
  id            uuid primary key default gen_random_uuid(),
  partner1_id   uuid references public.gp_persons(id) on delete set null,  -- thường là người trong họ
  partner2_id   uuid references public.gp_persons(id) on delete set null,  -- vợ / chồng (có thể trống)
  union_order   smallint not null default 1,     -- vợ cả = 1, vợ hai = 2…
  status        text not null default 'married' check (status in ('married','divorced','widowed','single')),
  married_year  smallint,
  note          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (partner1_id is null or partner2_id is null or partner1_id <> partner2_id)
);

do $$ begin
  alter table public.gp_persons
    add constraint gp_persons_parent_union_fk
    foreign key (parent_union_id) references public.gp_unions(id) on delete set null;
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------
--  3. Dòng thời gian
-- ------------------------------------------------------------
create table if not exists public.gp_events (
  id               uuid primary key default gen_random_uuid(),
  year             smallint not null,
  event_date       date,
  title            text not null,
  caption          text,
  event_type       text not null default 'Sự kiện dòng họ',
  branch_root_id   uuid references public.gp_persons(id) on delete set null,  -- chi (người đời 2); null = cả họ
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.gp_event_people (
  event_id   uuid not null references public.gp_events(id) on delete cascade,
  person_id  uuid not null references public.gp_persons(id) on delete cascade,
  primary key (event_id, person_id)
);

-- ------------------------------------------------------------
--  4. Ảnh (file nằm ở Supabase Storage, bucket gia-pha-media)
-- ------------------------------------------------------------
create table if not exists public.gp_photos (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid references public.gp_events(id) on delete cascade,
  person_id     uuid references public.gp_persons(id) on delete cascade,
  url           text not null,          -- ảnh lớn (≤ 1600px, WebP)
  thumb_url     text,                   -- ảnh nhỏ (≤ 480px) cho lưới / dòng thời gian
  storage_key   text,
  thumb_key     text,
  width         int,
  height        int,
  caption       text,
  taken_year    smallint,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now()
);

-- ------------------------------------------------------------
--  5. Cấu hình trang
-- ------------------------------------------------------------
create table if not exists public.gp_settings (
  key         text primary key,         -- 'site'
  value       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);
insert into public.gp_settings (key, value)
values ('site', '{"title":"Gia phả đại gia đình","subtitle":"","cover_url":null}')
on conflict (key) do nothing;

-- ------------------------------------------------------------
--  Chỉ mục
-- ------------------------------------------------------------
create index if not exists gp_persons_parent_union_idx on public.gp_persons(parent_union_id);
create index if not exists gp_unions_p1_idx            on public.gp_unions(partner1_id);
create index if not exists gp_unions_p2_idx            on public.gp_unions(partner2_id);
create index if not exists gp_events_year_idx          on public.gp_events(year);
create index if not exists gp_event_people_person_idx  on public.gp_event_people(person_id);
create index if not exists gp_photos_event_idx         on public.gp_photos(event_id);
create index if not exists gp_photos_person_idx        on public.gp_photos(person_id);

-- ------------------------------------------------------------
--  Trigger: tự cập nhật updated_at
-- ------------------------------------------------------------
create or replace function public.gp_touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists gp_persons_touch on public.gp_persons;
create trigger gp_persons_touch before update on public.gp_persons
  for each row execute function public.gp_touch_updated_at();
drop trigger if exists gp_unions_touch on public.gp_unions;
create trigger gp_unions_touch before update on public.gp_unions
  for each row execute function public.gp_touch_updated_at();
drop trigger if exists gp_events_touch on public.gp_events;
create trigger gp_events_touch before update on public.gp_events
  for each row execute function public.gp_touch_updated_at();

-- ------------------------------------------------------------
--  Trigger: xoá một người thì dọn các cặp hôn nhân rỗng.
--  Còn lại một người trong cặp → dồn về partner1. Không còn ai → xoá cặp,
--  các con tự tách ra (parent_union_id = null), không bị mất.
-- ------------------------------------------------------------
create or replace function public.gp_cleanup_unions() returns trigger
language plpgsql as $$
begin
  update public.gp_unions
     set partner1_id = partner2_id, partner2_id = null
   where partner1_id is null and partner2_id is not null;
  delete from public.gp_unions where partner1_id is null and partner2_id is null;
  return null;
end $$;

drop trigger if exists gp_persons_cleanup on public.gp_persons;
create trigger gp_persons_cleanup after delete on public.gp_persons
  for each statement execute function public.gp_cleanup_unions();

-- ------------------------------------------------------------
--  Row Level Security
--  Theo đúng cách các bảng E-WorkSheet đang làm: anon key đọc/ghi được,
--  việc "chỉ admin mới sửa" được kiểm ở giao diện (bảng accounts, role = 'admin').
--  ⚠ Ai có anon key (nằm công khai trong mã trang) vẫn ghi được bằng API.
--  Muốn khoá thật ở database: chuyển sang Supabase Auth và thay các policy
--  ghi bằng điều kiện auth.uid() (xem gia-pha/README.md, mục "Nâng cấp bảo mật").
-- ------------------------------------------------------------
alter table public.gp_persons      enable row level security;
alter table public.gp_unions       enable row level security;
alter table public.gp_events       enable row level security;
alter table public.gp_event_people enable row level security;
alter table public.gp_photos       enable row level security;
alter table public.gp_settings     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['gp_persons','gp_unions','gp_events','gp_event_people','gp_photos','gp_settings'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read',  t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for select using (true)', t || '_read', t);
    execute format('create policy %I on public.%I for all using (true) with check (true)', t || '_write', t);
  end loop;
end $$;

-- ------------------------------------------------------------
--  Kho ảnh: Supabase Storage bucket "gia-pha-media" (miễn phí 1GB, không cần thẻ)
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gia-pha-media',
  'gia-pha-media',
  true,
  6291456,
  array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "gp_media_select" on storage.objects;
drop policy if exists "gp_media_insert" on storage.objects;
drop policy if exists "gp_media_update" on storage.objects;
drop policy if exists "gp_media_delete" on storage.objects;

create policy "gp_media_select" on storage.objects
  for select using (bucket_id = 'gia-pha-media');
create policy "gp_media_insert" on storage.objects
  for insert with check (bucket_id = 'gia-pha-media');
create policy "gp_media_update" on storage.objects
  for update using (bucket_id = 'gia-pha-media') with check (bucket_id = 'gia-pha-media');
create policy "gp_media_delete" on storage.objects
  for delete using (bucket_id = 'gia-pha-media');

-- ------------------------------------------------------------
--  Nâng cấp: gắn tài khoản đăng nhập (bảng accounts) với một người trong gia phả.
--  Người đăng nhập sẽ thấy cây bên nội / bên ngoại của chính mình.
--  Database đã chạy file này từ trước: chỉ cần chạy riêng 2 lệnh dưới.
-- ------------------------------------------------------------
alter table public.gp_persons add column if not exists account_username text;
create unique index if not exists gp_persons_account_username_idx
  on public.gp_persons (lower(account_username)) where account_username is not null;

-- Kiểm tra
select table_name from information_schema.tables
 where table_schema = 'public' and table_name like 'gp\_%' order by table_name;
