-- Daraja and payment-writing RPCs must only be callable by the service role.
-- Recreate the payment entry point with support for both Kenyan mobile prefixes.
create or replace function public.begin_order_payment(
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

revoke all on function public.begin_order_payment(uuid, text, text, jsonb, uuid)
  from public, anon, authenticated;
revoke all on function public.record_payment_query(uuid, integer, text, payment_status)
  from public, anon, authenticated;
revoke all on function public.confirm_paid(uuid, text, integer, text)
  from public, anon, authenticated;
revoke all on function public.expire_pending_orders(integer)
  from public, anon, authenticated;

grant execute on function public.begin_order_payment(uuid, text, text, jsonb, uuid)
  to service_role;
grant execute on function public.record_payment_query(uuid, integer, text, payment_status)
  to service_role;
grant execute on function public.confirm_paid(uuid, text, integer, text)
  to service_role;
grant execute on function public.expire_pending_orders(integer)
  to service_role;
