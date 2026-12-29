alter table public.orders
  add column if not exists user_id uuid references auth.users(id) on delete set null;

update public.orders
set user_id = customer_id
where customer_id is not null;

create index orders_user_id_idx on public.orders (user_id) where user_id is not null;

create policy "Customers can read their own orders by user id"
  on public.orders for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.begin_order_payment_with_user(
  p_order_id uuid,
  p_customer_name text,
  p_phone text,
  p_items jsonb,
  p_customer_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
  v_order_id uuid;
begin
  if p_user_id is distinct from p_customer_id then
    raise exception 'INVALID_CUSTOMER_ID';
  end if;

  v_result := public.begin_order_payment(
    p_order_id,
    p_customer_name,
    p_phone,
    p_items,
    p_customer_id
  );
  v_order_id := (v_result ->> 'order_id')::uuid;

  if p_order_id is null and p_user_id is not null then
    update public.orders
    set user_id = p_user_id
    where id = v_order_id;
  end if;

  return v_result;
end;
$$;

revoke all on function public.begin_order_payment_with_user(uuid, text, text, jsonb, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.begin_order_payment_with_user(uuid, text, text, jsonb, uuid, uuid)
  to service_role;

create or replace function public.collect_order_by_code(
  p_pickup_code text,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
  v_items jsonb;
begin
  if not exists (
    select 1
    from public.staff_users
    where id = p_actor_id
      and is_active
      and role in ('STAFF', 'ADMIN')
  ) then
    raise exception 'UNAUTHORIZED_ACTOR';
  end if;

  select *
  into v_order
  from public.orders
  where pickup_code = p_pickup_code
    and status in ('PAID', 'PREPARING', 'READY')
  for update;

  if not found then
    return null;
  end if;

  update public.orders
  set status = 'COLLECTED',
      collected_at = now(),
      collected_by = p_actor_id
  where id = v_order.id
  returning * into v_order;

  insert into public.order_events (order_id, event, actor, detail)
  values (
    v_order.id,
    'COLLECTED',
    p_actor_id,
    jsonb_build_object('pickup_code', p_pickup_code)
  );

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'name', name_snapshot,
        'quantity', qty,
        'unit_price_kes', unit_price_kes
      )
      order by name_snapshot
    ),
    '[]'::jsonb
  )
  into v_items
  from public.order_items
  where order_id = v_order.id;

  return jsonb_build_object(
    'id', v_order.id,
    'customer_name', v_order.customer_name,
    'order_no', v_order.order_no,
    'items', v_items,
    'status', v_order.status
  );
end;
$$;

revoke all on function public.collect_order_by_code(text, uuid)
  from public, anon, authenticated;
grant execute on function public.collect_order_by_code(text, uuid)
  to service_role;
