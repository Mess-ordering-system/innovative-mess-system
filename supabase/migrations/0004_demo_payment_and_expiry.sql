create unique index if not exists sms_log_order_code_unique
  on public.sms_log (order_id, kind)
  where kind = 'CODE' and order_id is not null;

create or replace function public.queue_pickup_code_sms()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'PAID'
    and old.status is distinct from new.status
    and new.pickup_code is not null then
    insert into public.sms_log (order_id, phone, kind, message)
    values (
      new.id,
      new.phone,
      'CODE',
      format('Your Innovative Mess pickup code is %s for order %s.', new.pickup_code, new.order_no)
    )
    on conflict (order_id, kind)
      where kind = 'CODE' and order_id is not null
      do nothing;
  end if;
  return new;
end;
$$;

create trigger orders_queue_pickup_code_sms
  after update of status on public.orders
  for each row
  when (new.status = 'PAID')
  execute function public.queue_pickup_code_sms();

create or replace function public.expire_pending_orders(p_grace_seconds integer default 0)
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
    update public.orders as o
    set status = 'EXPIRED'
    where o.status = 'PENDING_PAYMENT'
      and o.expires_at < now() - make_interval(secs => greatest(p_grace_seconds, 0))
      and not exists (
        select 1
        from public.payments as p
        where p.order_id = o.id
          and p.status = 'SUCCESS'
      )
    returning o.id
  loop
    delete from public.stock_holds where order_id = v_order_id;
    insert into public.order_events (order_id, event)
    values (v_order_id, 'EXPIRED');
    v_expired_count := v_expired_count + 1;
  end loop;

  return v_expired_count;
end;
$$;

revoke all on function public.expire_pending_orders(integer) from public, anon, authenticated;
grant execute on function public.expire_pending_orders(integer) to service_role;
