create extension if not exists pgcrypto;

create type order_status as enum (
  'PENDING_PAYMENT', 'PAID', 'PREPARING', 'READY', 'COLLECTED',
  'EXPIRED', 'CANCELLED'
);

create type payment_status as enum (
  'INITIATED', 'SUCCESS', 'FAILED', 'CANCELLED', 'TIMEOUT'
);

create type staff_role as enum ('STAFF', 'ADMIN');

create table staff_users (
  id uuid primary key references auth.users(id),
  full_name text not null,
  role staff_role not null default 'STAFF',
  is_active boolean not null default true
);

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null,
  image_url text,
  category text not null check (category in ('breakfast', 'lunch', 'snack', 'drink')),
  price_kes integer not null check (price_kes >= 0),
  stock_qty integer check (stock_qty is null or stock_qty >= 0),
  sold_out boolean not null default false,
  is_active boolean not null default true,
  available_from time,
  closes_at time,
  created_at timestamptz not null default now()
);

create table daily_order_counters (
  counter_date date primary key,
  last_number integer not null check (last_number > 0)
);

create or replace function next_order_no()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  next_number integer;
begin
  insert into daily_order_counters (counter_date, last_number)
  values ((timezone('Africa/Nairobi', now()))::date, 1)
  on conflict (counter_date)
  do update set last_number = daily_order_counters.last_number + 1
  returning last_number into next_number;

  return 'A' || next_number::text;
end;
$$;

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null default next_order_no(),
  pickup_code text check (pickup_code is null or pickup_code ~ '^[A-HJ-NP-Z2-9]{5}$'),
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null,
  status order_status not null default 'PENDING_PAYMENT',
  total_kes integer not null check (total_kes >= 0),
  source text not null default 'ONLINE' check (source in ('ONLINE', 'OFFLINE_COUNTER')),
  needs_swap boolean not null default false,
  preorder_for timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  paid_at timestamptz,
  ready_at timestamptz,
  collected_at timestamptz,
  collected_by uuid references staff_users(id)
);

create unique index orders_code_active
  on orders (pickup_code) where status in ('PAID', 'PREPARING', 'READY');
create index orders_status_idx on orders (status, created_at);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid not null references menu_items(id),
  name_snapshot text not null,
  unit_price_kes integer not null,
  qty integer not null check (qty > 0)
);

create table stock_holds (
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid not null references menu_items(id),
  qty integer not null,
  expires_at timestamptz not null,
  primary key (order_id, menu_item_id)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  amount_kes integer not null,
  phone text not null,
  status payment_status not null default 'INITIATED',
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt text unique,
  result_code integer,
  result_desc text,
  status_query_count integer not null default 0,
  last_queried_at timestamptz,
  callback_received_at timestamptz,
  raw_callback jsonb,
  created_at timestamptz not null default now()
);
create index payments_open_idx on payments (status, created_at);

create table sms_log (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id),
  phone text not null,
  kind text not null,
  message text not null,
  provider_message_id text,
  status text not null default 'QUEUED',
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create table order_events (
  id bigserial primary key,
  order_id uuid not null references orders(id) on delete cascade,
  event text not null,
  actor uuid references staff_users(id),
  detail jsonb,
  created_at timestamptz not null default now()
);

create or replace function is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from staff_users
    where id = (select auth.uid()) and is_active
  );
$$;

create or replace function is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from staff_users
    where id = (select auth.uid()) and is_active and role = 'ADMIN'
  );
$$;

revoke all on function next_order_no() from public, anon, authenticated;
grant execute on function next_order_no() to service_role;

revoke all on function is_active_staff() from public;
revoke all on function is_active_admin() from public;
grant execute on function is_active_staff(), is_active_admin() to anon, authenticated;

alter table staff_users enable row level security;
alter table menu_items enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table stock_holds enable row level security;
alter table payments enable row level security;
alter table sms_log enable row level security;
alter table order_events enable row level security;
alter table daily_order_counters enable row level security;

create policy "Anyone can read active menu items"
  on menu_items for select to anon, authenticated
  using (is_active or is_active_admin());
create policy "Admins manage menu items"
  on menu_items for all to authenticated
  using (is_active_admin())
  with check (is_active_admin());

create policy "Staff can read orders"
  on orders for select to authenticated
  using (is_active_staff());
create policy "Customers can read their own orders"
  on orders for select to authenticated
  using (customer_id = (select auth.uid()));
create policy "Staff can read order items"
  on order_items for select to authenticated
  using (is_active_staff());
create policy "Customers can read their own order items"
  on order_items for select to authenticated
  using (
    exists (
      select 1 from orders
      where orders.id = order_items.order_id
        and orders.customer_id = (select auth.uid())
    )
  );
create policy "Staff can read payments"
  on payments for select to authenticated
  using (is_active_staff());
create policy "Staff can read SMS log"
  on sms_log for select to authenticated
  using (is_active_staff());
create policy "Staff can read order events"
  on order_events for select to authenticated
  using (is_active_staff());

create policy "Staff can read their own profile"
  on staff_users for select to authenticated
  using (id = (select auth.uid()));
create policy "Admins manage staff profiles"
  on staff_users for all to authenticated
  using (is_active_admin())
  with check (is_active_admin());

create or replace function begin_order_payment(
  p_order_id uuid,
  p_customer_name text,
  p_phone text,
  p_items jsonb,
  p_customer_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order orders%rowtype;
  v_line record;
  v_menu menu_items%rowtype;
  v_menu_id uuid;
  v_qty integer;
  v_reserved integer;
  v_total integer := 0;
  v_now_local time;
  v_payment_id uuid;
  v_recent_attempts integer;
begin
  if p_phone !~ '^254[17][0-9]{8}$' then
    raise exception 'INVALID_PHONE';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('payment-phone:' || p_phone, 0));

  select count(*) into v_recent_attempts
  from payments
  where phone = p_phone and created_at >= now() - interval '10 minutes';

  if v_recent_attempts >= 3 then
    raise exception 'PROMPT_RATE_LIMIT';
  end if;

  if p_order_id is null then
    if p_customer_name is null or length(btrim(p_customer_name)) not between 1 and 40
      or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
      raise exception 'INVALID_ORDER';
    end if;

    if exists (
      select 1
      from jsonb_to_recordset(p_items) as item(menu_item_id text, quantity integer)
      where item.menu_item_id is null or item.quantity is null or item.quantity <= 0
    ) then
      raise exception 'INVALID_ORDER_ITEMS';
    end if;

    v_now_local := (now() at time zone 'Africa/Nairobi')::time;

    for v_line in
      select item.menu_item_id, sum(item.quantity)::integer as quantity
      from jsonb_to_recordset(p_items) as item(menu_item_id text, quantity integer)
      group by item.menu_item_id
      order by item.menu_item_id
    loop
      begin
        v_menu_id := v_line.menu_item_id::uuid;
      exception when invalid_text_representation then
        raise exception 'INVALID_ORDER_ITEMS';
      end;
      v_qty := v_line.quantity;

      select * into v_menu from menu_items where id = v_menu_id for update;
      if not found or not v_menu.is_active or v_menu.sold_out then
        raise exception 'ITEM_UNAVAILABLE';
      end if;

      if (v_menu.available_from is not null and v_now_local < v_menu.available_from)
        or (v_menu.closes_at is not null and v_now_local >= v_menu.closes_at) then
        raise exception 'ITEM_OUTSIDE_SERVING_HOURS';
      end if;

      if v_menu.stock_qty is not null then
        select coalesce(sum(h.qty), 0)::integer into v_reserved
        from stock_holds h
        join orders held_order on held_order.id = h.order_id
        where h.menu_item_id = v_menu_id
          and h.expires_at > now()
          and held_order.status = 'PENDING_PAYMENT';

        if v_menu.stock_qty - v_reserved < v_qty then
          raise exception 'INSUFFICIENT_STOCK';
        end if;
      end if;

      v_total := v_total + v_menu.price_kes * v_qty;
    end loop;

    insert into orders (
      customer_name, phone, customer_id, total_kes, expires_at
    )
    values (
      btrim(p_customer_name), p_phone, p_customer_id, v_total, now() + interval '2 minutes'
    )
    returning * into v_order;

    for v_line in
      select item.menu_item_id, sum(item.quantity)::integer as quantity
      from jsonb_to_recordset(p_items) as item(menu_item_id text, quantity integer)
      group by item.menu_item_id
      order by item.menu_item_id
    loop
      v_menu_id := v_line.menu_item_id::uuid;
      v_qty := v_line.quantity;
      select * into v_menu from menu_items where id = v_menu_id;

      insert into order_items (order_id, menu_item_id, name_snapshot, unit_price_kes, qty)
      values (v_order.id, v_menu.id, v_menu.name, v_menu.price_kes, v_qty);

      if v_menu.stock_qty is not null then
        insert into stock_holds (order_id, menu_item_id, qty, expires_at)
        values (v_order.id, v_menu.id, v_qty, v_order.expires_at);
      end if;
    end loop;

    insert into order_events (order_id, event, detail)
    values (v_order.id, 'CREATED', jsonb_build_object('source', 'ONLINE'));
  else
    select * into v_order from orders where id = p_order_id for update;
    if not found
      or v_order.status <> 'PENDING_PAYMENT'
      or v_order.expires_at <= now()
      or v_order.phone <> p_phone
      or (v_order.customer_id is not null and v_order.customer_id is distinct from p_customer_id) then
      raise exception 'ORDER_NOT_RETRYABLE';
    end if;
  end if;

  insert into payments (order_id, amount_kes, phone)
  values (v_order.id, v_order.total_kes, v_order.phone)
  returning id into v_payment_id;

  return jsonb_build_object(
    'order_id', v_order.id,
    'payment_id', v_payment_id,
    'order_no', v_order.order_no,
    'total_kes', v_order.total_kes,
    'expires_at', v_order.expires_at,
    'prompt_created_at', now()
  );
end;
$$;

create or replace function record_payment_query(
  p_payment_id uuid,
  p_result_code integer,
  p_result_desc text,
  p_terminal_status payment_status default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_terminal_status is not null and p_terminal_status not in ('FAILED', 'CANCELLED', 'TIMEOUT') then
    raise exception 'INVALID_PAYMENT_STATUS';
  end if;

  update payments
  set status_query_count = status_query_count + 1,
      last_queried_at = now(),
      result_code = p_result_code,
      result_desc = p_result_desc,
      status = case
        when p_terminal_status is not null and status <> 'SUCCESS' then p_terminal_status
        else status
      end
  where id = p_payment_id;
end;
$$;

create or replace function confirm_paid(
  p_payment_id uuid,
  p_mpesa_receipt text,
  p_result_code integer,
  p_result_desc text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment payments%rowtype;
  v_order orders%rowtype;
  v_line record;
  v_menu menu_items%rowtype;
  v_reserved integer;
  v_can_fulfill boolean := true;
  v_needs_swap boolean := false;
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_attempt integer;
begin
  if p_mpesa_receipt is null or btrim(p_mpesa_receipt) = '' then
    raise exception 'MISSING_MPESA_RECEIPT';
  end if;

  select * into v_payment from payments where id = p_payment_id for update;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;

  if v_payment.status = 'SUCCESS' and v_payment.mpesa_receipt = p_mpesa_receipt then
    select * into v_order from orders where id = v_payment.order_id;
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'idempotent', true);
  end if;

  if exists (
    select 1 from payments
    where mpesa_receipt = p_mpesa_receipt and id <> p_payment_id
  ) then
    raise exception 'MPESA_RECEIPT_ALREADY_USED';
  end if;

  select * into v_order from orders where id = v_payment.order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  update payments
  set status = 'SUCCESS',
      mpesa_receipt = p_mpesa_receipt,
      result_code = p_result_code,
      result_desc = p_result_desc
  where id = p_payment_id;

  if v_order.status in ('PAID', 'PREPARING', 'READY', 'COLLECTED') then
    delete from stock_holds where order_id = v_order.id;
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'idempotent', true);
  end if;

  for v_line in
    select menu_item_id, qty from order_items where order_id = v_order.id order by menu_item_id
  loop
    select * into v_menu from menu_items where id = v_line.menu_item_id for update;
    if v_menu.stock_qty is not null then
      select coalesce(sum(h.qty), 0)::integer into v_reserved
      from stock_holds h
      join orders held_order on held_order.id = h.order_id
      where h.menu_item_id = v_menu.id
        and h.order_id <> v_order.id
        and h.expires_at > now()
        and held_order.status = 'PENDING_PAYMENT';

      if v_menu.stock_qty - v_reserved < v_line.qty
        or (v_order.status = 'EXPIRED' and (not v_menu.is_active or v_menu.sold_out)) then
        v_can_fulfill := false;
      end if;
    elsif v_order.status = 'EXPIRED' and (not v_menu.is_active or v_menu.sold_out) then
      v_can_fulfill := false;
    end if;
  end loop;

  if v_order.status = 'EXPIRED' and not v_can_fulfill then
    v_needs_swap := true;
  elsif not v_can_fulfill then
    raise exception 'HELD_STOCK_UNAVAILABLE';
  else
    for v_line in
      select menu_item_id, qty from order_items where order_id = v_order.id
    loop
      update menu_items
      set stock_qty = stock_qty - v_line.qty,
          sold_out = (stock_qty - v_line.qty = 0)
      where id = v_line.menu_item_id and stock_qty is not null;
    end loop;
  end if;

  for v_attempt in 1..10 loop
    select string_agg(
      substr(v_alphabet, (get_byte(gen_random_bytes(1), 0) % length(v_alphabet)) + 1, 1),
      ''
    ) into v_code
    from generate_series(1, 5);

    begin
      update orders
      set status = 'PAID',
          paid_at = coalesce(paid_at, now()),
          pickup_code = v_code,
          needs_swap = v_needs_swap
      where id = v_order.id;
      exit;
    exception when unique_violation then
      if v_attempt = 10 then
        raise exception 'PICKUP_CODE_GENERATION_FAILED';
      end if;
    end;
  end loop;

  delete from stock_holds where order_id = v_order.id;
  insert into order_events (order_id, event, detail)
  values (
    v_order.id,
    'PAID',
    jsonb_build_object('mpesa_receipt', p_mpesa_receipt, 'needs_swap', v_needs_swap)
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'status', 'PAID',
    'needs_swap', v_needs_swap,
    'idempotent', false
  );
end;
$$;

create or replace function expire_pending_orders(p_grace_seconds integer default 30)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_expired_count integer := 0;
begin
  for v_order_id in
    update orders
    set status = 'EXPIRED'
    where status = 'PENDING_PAYMENT'
      and expires_at < now() - make_interval(secs => greatest(p_grace_seconds, 0))
    returning id
  loop
    delete from stock_holds where order_id = v_order_id;
    insert into order_events (order_id, event)
    values (v_order_id, 'EXPIRED');
    v_expired_count := v_expired_count + 1;
  end loop;

  return v_expired_count;
end;
$$;

grant select on menu_items to anon, authenticated;
grant insert, update, delete on menu_items to authenticated;
grant select, insert, update, delete on staff_users to authenticated;
grant select on orders, order_items, payments, sms_log, order_events to authenticated;
grant all on staff_users, menu_items, orders, order_items, stock_holds,
  payments, sms_log, order_events, daily_order_counters to service_role;
grant usage, select on sequence order_events_id_seq to service_role;

revoke all on function begin_order_payment(uuid, text, text, jsonb, uuid) from public, anon, authenticated;
revoke all on function record_payment_query(uuid, integer, text, payment_status) from public, anon, authenticated;
revoke all on function confirm_paid(uuid, text, integer, text) from public, anon, authenticated;
revoke all on function expire_pending_orders(integer) from public, anon, authenticated;
grant execute on function begin_order_payment(uuid, text, text, jsonb, uuid) to service_role;
grant execute on function record_payment_query(uuid, integer, text, payment_status) to service_role;
grant execute on function confirm_paid(uuid, text, integer, text) to service_role;
grant execute on function expire_pending_orders(integer) to service_role;

create view daily_summary with (security_invoker = true) as
select date_trunc('day', created_at) as day,
       count(*) filter (where status in ('PAID', 'PREPARING', 'READY', 'COLLECTED')) as paid_orders,
       coalesce(sum(total_kes) filter (where status in ('PAID', 'PREPARING', 'READY', 'COLLECTED')), 0) as sales_kes,
       count(*) filter (where needs_swap and status <> 'COLLECTED') as late_paid_waiting
from orders
group by 1;

revoke all on daily_summary from anon, authenticated;
grant select on daily_summary to authenticated;
