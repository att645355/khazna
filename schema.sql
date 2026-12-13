-- ============================================================
--  الخزنة — قاعدة البيانات والصلاحيات (Supabase SQL Editor)
--  الصق الملف كله مرة واحدة واضغط Run.
--  آمن تتشغل أكتر من مرة (idempotent) ما عدا سطر كلمة السر.
-- ============================================================
create extension if not exists pgcrypto;

-- 1) إعدادات الخزنة (كلمة السر مخزّنة مشفّرة bcrypt، مفيش حد يقدر يقراها من الموقع)
create table if not exists public.khazna_settings (
  key   text primary key,
  value text not null
);
insert into public.khazna_settings(key, value)
values ('password_hash', crypt('KHZ-CHANGE-ME', gen_salt('bf')))
on conflict (key) do nothing;

-- 2) الأدمن (أحمودي) — صف واحد بالـ user id بتاعه
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- 3) طلبات الوصول (كل طلب ليه مدة ويمكن إلغاؤه)
create table if not exists public.access_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  label       text,
  status      text not null default 'pending' check (status in ('pending','approved','denied')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  expires_at  timestamptz,
  revoked_at  timestamptz
);
create index if not exists access_requests_user_idx on public.access_requests(user_id);

-- 4) الفولدرات
create table if not exists public.folders (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- 5) الملفات (صور/فيديو/صوت/ملفات) — الملف نفسه في تخزين خاص، هنا البيانات الوصفية بس
create table if not exists public.items (
  id           uuid primary key default gen_random_uuid(),
  folder_id    uuid not null references public.folders(id) on delete cascade,
  kind         text not null check (kind in ('image','video','audio','file')),
  name         text not null,
  storage_path text not null unique,
  mime         text,
  size_bytes   bigint,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists items_folder_idx on public.items(folder_id);

-- ============================================================
--  دوال التحقق
-- ============================================================
create or replace function public.khazna_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

create or replace function public.khazna_has_access() returns boolean
language sql stable security definer set search_path = public as $$
  select public.khazna_is_admin() or exists (
    select 1 from public.access_requests r
    where r.user_id = auth.uid()
      and r.status = 'approved'
      and r.revoked_at is null
      and r.expires_at is not null
      and r.expires_at > now()
  );
$$;

create or replace function public.khazna_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.access_requests;
begin
  if auth.uid() is null then
    return jsonb_build_object('is_admin', false, 'status', 'anon');
  end if;
  if public.khazna_is_admin() then
    return jsonb_build_object('is_admin', true, 'status', 'approved');
  end if;
  select * into r from public.access_requests
   where user_id = auth.uid() order by created_at desc limit 1;
  if r.id is null then
    return jsonb_build_object('is_admin', false, 'status', 'none');
  end if;
  if r.status = 'approved' and r.revoked_at is null and r.expires_at > now() then
    return jsonb_build_object('is_admin', false, 'status', 'approved', 'expires_at', r.expires_at, 'label', r.label);
  end if;
  if r.status = 'approved' then
    return jsonb_build_object('is_admin', false, 'status', 'expired');
  end if;
  return jsonb_build_object('is_admin', false, 'status', r.status);
end $$;

-- التحقق من كلمة السر + إنشاء طلب معلّق (كل حاجة server-side، مفيش كلمة سر في المتصفح)
create or replace function public.khazna_request_access(p_pw text, p_label text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare h text;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'لازم تسجيل دخول أول');
  end if;
  select value into h from public.khazna_settings where key = 'password_hash';
  if h is null then
    return jsonb_build_object('ok', false, 'reason', 'كلمة سر الخزنة مش متظبطة');
  end if;
  if crypt(p_pw, h) <> h then
    return jsonb_build_object('ok', false, 'reason', 'كلمة السر غلط');
  end if;
  if exists (select 1 from public.access_requests r
              where r.user_id = auth.uid() and r.status = 'approved'
                and r.revoked_at is null and r.expires_at > now()) then
    return jsonb_build_object('ok', true, 'status', 'approved');
  end if;
  update public.access_requests
     set label = coalesce(p_label, label), created_at = now(), status = 'pending',
         decided_at = null, expires_at = null, revoked_at = null
   where user_id = auth.uid() and status = 'pending';
  if not found then
    insert into public.access_requests(user_id, label) values (auth.uid(), p_label);
  end if;
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;

-- موافقة/رفض/إلغاء (للأدمن من الموقع)
create or replace function public.khazna_decide(p_request uuid, p_action text, p_hours int default 24)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.khazna_is_admin() then
    return jsonb_build_object('ok', false, 'reason', 'not admin');
  end if;
  if p_action = 'approve' then
    update public.access_requests
       set status = 'approved', decided_at = now(), revoked_at = null,
           expires_at = case when p_hours is null or p_hours <= 0 then now() + interval '10 years'
                             else now() + (p_hours || ' hours')::interval end
     where id = p_request;
  elsif p_action = 'deny' then
    update public.access_requests set status = 'denied', decided_at = now() where id = p_request;
  elsif p_action = 'revoke' then
    update public.access_requests set revoked_at = now() where id = p_request;
  else
    return jsonb_build_object('ok', false, 'reason', 'unknown action');
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.khazna_status() from public;
revoke all on function public.khazna_request_access(text, text) from public;
revoke all on function public.khazna_decide(uuid, text, int) from public;
revoke all on function public.khazna_is_admin() from public;
revoke all on function public.khazna_has_access() from public;
grant execute on function public.khazna_status() to authenticated;
grant execute on function public.khazna_request_access(text, text) to authenticated;
grant execute on function public.khazna_decide(uuid, text, int) to authenticated;
grant execute on function public.khazna_is_admin() to authenticated;
grant execute on function public.khazna_has_access() to authenticated;

-- ============================================================
--  RLS: مفيش أي قراءة للفولدرات/الملفات إلا بموافقة سارية
-- ============================================================
alter table public.khazna_settings  enable row level security;
alter table public.admins           enable row level security;
alter table public.access_requests  enable row level security;
alter table public.folders          enable row level security;
alter table public.items            enable row level security;

drop policy if exists folders_read   on public.folders;
drop policy if exists folders_write  on public.folders;
create policy folders_read  on public.folders for select to authenticated using (public.khazna_has_access());
create policy folders_write on public.folders for all    to authenticated using (public.khazna_is_admin()) with check (public.khazna_is_admin());

drop policy if exists items_read   on public.items;
drop policy if exists items_write  on public.items;
create policy items_read  on public.items for select to authenticated using (public.khazna_has_access());
create policy items_write on public.items for all    to authenticated using (public.khazna_is_admin()) with check (public.khazna_is_admin());

drop policy if exists req_read        on public.access_requests;
drop policy if exists req_admin_write on public.access_requests;
create policy req_read on public.access_requests for select to authenticated
  using (user_id = auth.uid() or public.khazna_is_admin());
create policy req_admin_write on public.access_requests for update to authenticated
  using (public.khazna_is_admin()) with check (public.khazna_is_admin());
-- مفيش INSERT policy: الطلبات بتتعمل من الدالة بس

drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select to authenticated
  using (user_id = auth.uid() or public.khazna_is_admin());

-- ============================================================
--  التخزين الخاص: bucket مقفول (private) + صلاحيات
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('vault', 'vault', false, 52428800)
on conflict (id) do update set public = false;

drop policy if exists vault_read   on storage.objects;
drop policy if exists vault_insert on storage.objects;
drop policy if exists vault_update on storage.objects;
drop policy if exists vault_delete on storage.objects;

create policy vault_read on storage.objects for select to authenticated
  using (bucket_id = 'vault' and public.khazna_has_access());
create policy vault_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'vault' and public.khazna_is_admin());
create policy vault_update on storage.objects for update to authenticated
  using (bucket_id = 'vault' and public.khazna_is_admin());
create policy vault_delete on storage.objects for delete to authenticated
  using (bucket_id = 'vault' and public.khazna_is_admin());

-- ============================================================
--  بعد ما تعمل حسابك (Authentication → Users → Add user):
--  1) بدّل كلمة سر الخزنة:
--     update public.khazna_settings set value = crypt('كلمة-السر-بتاعتك', gen_salt('bf')) where key='password_hash';
--  2) خلّي حسابك أدمن:
--     insert into public.admins(user_id) select id from auth.users where email='الايميل-بتاعك' on conflict do nothing;
--  3) اتأكد:
--     select (select count(*) from public.admins) as admins, (select count(*) from storage.buckets where id='vault') as bucket;
-- ============================================================
