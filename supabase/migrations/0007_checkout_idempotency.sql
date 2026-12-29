alter table public.orders
  add column idempotency_key uuid;

create unique index orders_idempotency_key_uidx
  on public.orders (idempotency_key)
  where idempotency_key is not null;

create or replace function public.begin_order_payment_idempotent(
  p_idempotency_key uuid,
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
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
begin
  if p_idempotency_key is null then
    raise exception 'MISSING_IDEMPOTENCY_KEY';
  end if;
  if p_user_id is distinct from p_customer_id then
    raise exception 'INVALID_CUSTOMER_ID';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('checkout-idempotency:' || p_idempotency_key::text, 0)
  );

  select *
  into v_order
  from public.orders
  where idempotency_key = p_idempotency_key
  for update;

  if found then
    if (p_order_id is not null and p_order_id is distinct from v_order.id)
      or v_order.phone <> p_phone
      or (v_order.customer_id is not null and v_order.customer_id is distinct from p_customer_id) then
      raise exception 'IDEMPOTENCY_KEY_MISMATCH';
    end if;

    select *
    into v_payment
    from public.payments
    where order_id = v_order.id
    order by created_at desc
    limit 1
    for update;

    if not found then
      raise exception 'IDEMPOTENCY_PAYMENT_NOT_FOUND';
    end if;

    return jsonb_build_object(
      'order_id', v_order.id,
      'payment_id', v_payment.id,
      'order_no', v_order.order_no,
      'total_kes', v_order.total_kes,
      'expires_at', v_order.expires_at,
      'prompt_created_at', v_payment.created_at,
      'checkout_request_id', v_payment.checkout_request_id,
      'payment_status', v_payment.status,
      'payment_result_desc', v_payment.result_desc,
      'reused', true
    );
  end if;

  v_result := public.begin_order_payment_with_user(
    p_order_id,
    p_customer_name,
    p_phone,
    p_items,
    p_customer_id,
    p_user_id
  );

  update public.orders
  set idempotency_key = p_idempotency_key
  where id = (v_result ->> 'order_id')::uuid;

  return v_result || jsonb_build_object(
    'checkout_request_id', null,
    'payment_status', 'INITIATED',
    'payment_result_desc', null,
    'reused', false
  );
end;
$$;

revoke all on function public.begin_order_payment_idempotent(uuid, uuid, text, text, jsonb, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.begin_order_payment_idempotent(uuid, uuid, text, text, jsonb, uuid, uuid)
  to service_role;
