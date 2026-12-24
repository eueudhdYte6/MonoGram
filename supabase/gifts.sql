-- MonoGram gifts migration.
-- Apply in Supabase SQL Editor after schema.sql.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gift-assets',
  'gift-assets',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/json']
)
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 80),
  price integer not null check (price between 1 and 1000000),
  kind text not null check (kind in ('regular', 'collectible')),
  asset_url text not null,
  asset_type text not null check (asset_type in ('image', 'animated', 'lottie')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gift_inventory (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  gift_id uuid not null references public.gifts(id) on delete cascade,
  kind text not null check (kind in ('regular', 'collectible')),
  acquired_at timestamptz not null default now(),
  visible_in_profile boolean not null default true,
  source text not null default 'purchase' check (source in ('purchase', 'received')),
  received_from uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists gift_inventory_owner_idx
  on public.gift_inventory(owner_id, acquired_at desc);
create unique index if not exists gift_inventory_collectible_owner_idx
  on public.gift_inventory(owner_id, gift_id)
  where kind = 'collectible';

alter table public.dm_conversations
  add column if not exists is_saved_messages boolean not null default false,
  add column if not exists title text;

alter table public.star_transactions
  add column if not exists reference_gift_id uuid references public.gifts(id) on delete set null;

alter table public.gifts enable row level security;
alter table public.gift_inventory enable row level security;

revoke all on public.gifts from public, anon, authenticated;
revoke all on public.gift_inventory from public, anon, authenticated;
grant all on public.gifts to service_role;
grant all on public.gift_inventory to service_role;

create or replace function public.demo_get_saved_messages_conversation(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  conversation_id uuid;
begin
  select first_member.conversation_id into conversation_id
  from public.dm_members first_member
  join public.dm_conversations conversation
    on conversation.id = first_member.conversation_id
  where first_member.user_id = p_user_id
    and conversation.is_saved_messages = true
    and (
      select count(*) from public.dm_members member_count
      where member_count.conversation_id = first_member.conversation_id
    ) = 1
  limit 1;

  if conversation_id is null then
    insert into public.dm_conversations (is_saved_messages, title)
    values (true, 'Избранное')
    returning id into conversation_id;
    insert into public.dm_members (conversation_id, user_id)
    values (conversation_id, p_user_id);
  end if;
  return conversation_id;
end;
$$;

create or replace function public.get_or_create_demo_user(p_phone text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  demo_user_id uuid;
  generated_id uuid;
begin
  if p_phone !~ '^[+]7[0-9]{10}$' then
    raise exception 'Некорректный номер телефона';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_phone, 0));
  select user_id into demo_user_id from public.demo_users where phone = p_phone;
  if demo_user_id is not null then
    return demo_user_id;
  end if;

  generated_id := gen_random_uuid();
  insert into public.profiles (id, display_name)
  values (generated_id, 'Новый пользователь');
  insert into public.star_wallets (user_id, balance)
  values (generated_id, 100);
  insert into public.star_transactions (user_id, amount, reason)
  values (generated_id, 100, 'welcome_bonus');
  insert into public.demo_users (phone, user_id)
  values (p_phone, generated_id);
  perform public.demo_get_saved_messages_conversation(generated_id);
  return generated_id;
end;
$$;

create or replace function public.demo_purchase_gift(p_user_id uuid, p_gift_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  gift_row public.gifts%rowtype;
  inventory_id uuid;
  conversation_id uuid;
  new_balance integer;
begin
  select * into gift_row from public.gifts where id = p_gift_id;
  if gift_row.id is null then raise exception 'Подарок не найден'; end if;
  if gift_row.kind = 'collectible' and exists (
    select 1 from public.gift_inventory
    where owner_id = p_user_id and gift_id = p_gift_id
  ) then
    raise exception 'Коллекционный подарок уже есть в вашем Избранном';
  end if;

  update public.star_wallets
  set balance = balance - gift_row.price, updated_at = now()
  where user_id = p_user_id and balance >= gift_row.price
  returning balance into new_balance;
  if new_balance is null then raise exception 'Недостаточно звёзд'; end if;

  insert into public.star_transactions (user_id, amount, reason, reference_gift_id)
  values (p_user_id, -gift_row.price, 'gift_purchase', gift_row.id);

  if gift_row.kind = 'collectible' then
    insert into public.gift_inventory (owner_id, gift_id, kind, source)
    values (p_user_id, gift_row.id, gift_row.kind, 'purchase')
    on conflict do nothing
    returning id into inventory_id;
    if inventory_id is null then
      select id into inventory_id
      from public.gift_inventory
      where owner_id = p_user_id and gift_id = gift_row.id
      limit 1;
    end if;
  else
    insert into public.gift_inventory (owner_id, gift_id, kind, source)
    values (p_user_id, gift_row.id, gift_row.kind, 'purchase')
    returning id into inventory_id;
  end if;

  conversation_id := public.demo_get_saved_messages_conversation(p_user_id);
  insert into public.dm_messages (conversation_id, author_id, content)
  values (
    conversation_id,
    p_user_id,
    'MONOGRAM_GIFT_V1:' || jsonb_build_object(
      'giftId', gift_row.id,
      'inventoryId', inventory_id
    )::text
  );
  return new_balance;
end;
$$;

create or replace function public.demo_send_gift(
  p_user_id uuid,
  p_gift_id uuid,
  p_target_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  source_inventory public.gift_inventory%rowtype;
  gift_row public.gifts%rowtype;
  target_inventory_id uuid;
  conversation_id uuid;
  target_public_id bigint;
begin
  select * into source_inventory
  from public.gift_inventory
  where owner_id = p_user_id and gift_id = p_gift_id
  order by acquired_at desc
  limit 1;
  if source_inventory.id is null then raise exception 'Подарок не найден в вашем Избранном'; end if;
  select * into gift_row from public.gifts where id = p_gift_id;
  if gift_row.id is null then raise exception 'Подарок не найден'; end if;

  if p_target_id = p_user_id then
    conversation_id := public.demo_get_saved_messages_conversation(p_user_id);
    target_inventory_id := source_inventory.id;
  else
    select public_id into target_public_id from public.profiles where id = p_target_id;
    if target_public_id is null then raise exception 'Получатель не найден'; end if;
    select public.demo_start_conversation(p_user_id, target_public_id::text)
      into conversation_id;

    if gift_row.kind = 'collectible' then
      if exists (
        select 1 from public.gift_inventory
        where owner_id = p_target_id and gift_id = p_gift_id
      ) then
        delete from public.gift_inventory where id = source_inventory.id;
        select id into target_inventory_id
        from public.gift_inventory
        where owner_id = p_target_id and gift_id = p_gift_id
        limit 1;
      else
        update public.gift_inventory
        set owner_id = p_target_id,
            source = 'received',
            received_from = p_user_id,
            acquired_at = now(),
            visible_in_profile = true
        where id = source_inventory.id
        returning id into target_inventory_id;
      end if;
    else
      insert into public.gift_inventory (
        owner_id, gift_id, kind, source, received_from, visible_in_profile
      )
      values (
        p_target_id, p_gift_id, gift_row.kind, 'received', p_user_id, true
      )
      returning id into target_inventory_id;
    end if;
  end if;

  insert into public.dm_messages (conversation_id, author_id, content)
  values (
    conversation_id,
    p_user_id,
    'MONOGRAM_GIFT_V1:' || jsonb_build_object(
      'giftId', p_gift_id,
      'inventoryId', target_inventory_id
    )::text
  );
  return conversation_id;
end;
$$;

revoke all on function public.demo_get_saved_messages_conversation(uuid) from public, anon, authenticated;
revoke all on function public.demo_purchase_gift(uuid, uuid) from public, anon, authenticated;
revoke all on function public.demo_send_gift(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.demo_get_saved_messages_conversation(uuid) to service_role;
grant execute on function public.demo_purchase_gift(uuid, uuid) to service_role;
grant execute on function public.demo_send_gift(uuid, uuid, uuid) to service_role;
