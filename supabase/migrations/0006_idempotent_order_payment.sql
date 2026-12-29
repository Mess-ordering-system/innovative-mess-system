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
  v_order public.orders%rowtype;
  v_recent_payment public.payments%rowtype;
begin
  if p_user_id is distinct from p_customer_id then
    raise exception 'INVALID_CUSTOMER_ID';
  end if;

  if p_order_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('order-payment:' || p_order_id::text, 0));

    select *
    into v_order
    from public.orders
    where id = p_order_id
    for update;

    if not found
      or v_order.status <> 'PENDING_PAYMENT'
      or v_order.expires_at <= now()
      or v_order.phone <> p_phone
      or (v_order.customer_id is not null and v_order.customer_id is distinct from p_customer_id) then
      raise exception 'ORDER_NOT_RETRYABLE';
    end if;

    select *
    into v_recent_payment
    from public.payments
    where order_id = p_order_id
      and status = 'INITIATED'
      and created_at >= now() - interval '60 seconds'
    order by created_at desc
    limit 1
    for update;

    if found then
      return jsonb_build_object(
        'order_id', v_order.id,
        'payment_id', v_recent_payment.id,
        'order_no', v_order.order_no,
        'total_kes', v_order.total_kes,
        'expires_at', v_order.expires_at,
        'prompt_created_at', v_recent_payment.created_at,
        'checkout_request_id', v_recent_payment.checkout_request_id,
        'reused', true
      );
    end if;
  end if;

  v_result := public.begin_order_payment(
    p_order_id,
    p_customer_name,
    p_phone,
    p_items,
    p_customer_id
  );

  if p_order_id is null and p_user_id is not null then
    update public.orders
    set user_id = p_user_id
    where id = (v_result ->> 'order_id')::uuid;
  end if;

  return v_result || jsonb_build_object(
    'checkout_request_id', null,
    'reused', false
  );
end;
$$;

revoke all on function public.begin_order_payment_with_user(uuid, text, text, jsonb, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.begin_order_payment_with_user(uuid, text, text, jsonb, uuid, uuid)
  to service_role;
