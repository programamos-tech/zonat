-- Consultas de solo lectura para el bot de Telegram.
-- No cambia tablas ni datos. Solo el servidor (service_role) puede ejecutarlas:
-- la clave pública (anon) no tiene acceso.

create or replace function public.bot_ventas_por_periodo(p_desde date, p_hasta date, p_tienda text)
returns table (tienda text, ventas bigint, total bigint, efectivo bigint, transferencia bigint, credito bigint, mixto bigint)
language sql stable security invoker
set search_path = public
set statement_timeout = '15s'
as $fn$
select q.tienda::text, q.ventas::bigint, q.total::bigint, q.efectivo::bigint, q.transferencia::bigint, q.credito::bigint, q.mixto::bigint from (
select t.name tienda, count(*) ventas, sum(v.total)::bigint total,
  coalesce(sum(v.total) filter (where v.payment_method='cash'),0)::bigint efectivo,
  coalesce(sum(v.total) filter (where v.payment_method='transfer'),0)::bigint transferencia,
  coalesce(sum(v.total) filter (where v.payment_method='credit'),0)::bigint credito,
  coalesce(sum(v.total) filter (where v.payment_method='mixed'),0)::bigint mixto
from sales v join stores t on t.id=v.store_id
where v.status='completed'
  and v.created_at >= (p_desde::timestamp at time zone 'America/Bogota')
  and v.created_at < ((p_hasta + 1)::timestamp at time zone 'America/Bogota')
  and (p_tienda='' or t.name ilike '%'||p_tienda||'%')
group by grouping sets ((t.name),()) order by total desc nulls last
) q
$fn$;

create or replace function public.bot_mas_vendidos(p_desde date, p_hasta date, p_tienda text, p_orden text)
returns table (codigo text, producto text, unidades int, plata bigint)
language sql stable security invoker
set search_path = public
set statement_timeout = '15s'
as $fn$
select q.codigo::text, q.producto::text, q.unidades::int, q.plata::bigint from (
select i.product_reference_code codigo, max(i.product_name) producto,
  sum(i.quantity)::int unidades, sum(i.total)::bigint plata
from sale_items i join sales v on v.id=i.sale_id join stores t on t.id=v.store_id
where v.status='completed'
  and v.created_at >= (p_desde::timestamp at time zone 'America/Bogota')
  and v.created_at < ((p_hasta + 1)::timestamp at time zone 'America/Bogota')
  and (p_tienda='' or t.name ilike '%'||p_tienda||'%')
group by 1
order by case when p_orden='plata' then sum(i.total) else sum(i.quantity) end desc
limit 10
) q
$fn$;

create or replace function public.bot_stock_bajo(p_tienda text)
returns table (tienda text, codigo text, producto text, bodega int, en_local int, vendidas_30_dias int)
language sql stable security invoker
set search_path = public
set statement_timeout = '15s'
as $fn$
select q.tienda::text, q.codigo::text, q.producto::text, q.bodega::int, q.en_local::int, q.vendidas_30_dias::int from (
with s as (
  -- La tienda principal guarda su inventario en products; las demás, en store_stock
  select '00000000-0000-0000-0000-000000000001'::uuid store_id, id product_id,
         coalesce(stock_warehouse,0) bodega, coalesce(stock_store,0) en_local, price
  from products where status='active'
  union all
  select store_id, product_id,
         case when location='bodega' then quantity else 0 end,
         case when location='bodega' then 0 else quantity end, price
  from store_stock
), v as (
  select v.store_id, i.product_id, sum(i.quantity)::int vendidas
  from sale_items i join sales v on v.id=i.sale_id
  where v.status='completed' and v.created_at > now()-interval '30 days'
  group by 1,2
)
select t.name tienda, p.reference codigo, p.name producto, s.bodega, s.en_local, v.vendidas vendidas_30_dias
from s join v on v.store_id=s.store_id and v.product_id=s.product_id
join products p on p.id=s.product_id join stores t on t.id=s.store_id
where s.bodega+s.en_local <= 5
  and (p_tienda='' or t.name ilike '%'||p_tienda||'%')
order by v.vendidas desc limit 15
) q
$fn$;

create or replace function public.bot_buscar_producto(p_producto text)
returns table (codigo text, producto text, precio bigint, tienda text, bodega int, en_local int)
language sql stable security invoker
set search_path = public
set statement_timeout = '15s'
as $fn$
select q.codigo::text, q.producto::text, q.precio::bigint, q.tienda::text, q.bodega::int, q.en_local::int from (
with s as (
  -- La tienda principal guarda su inventario en products; las demás, en store_stock
  select '00000000-0000-0000-0000-000000000001'::uuid store_id, id product_id,
         coalesce(stock_warehouse,0) bodega, coalesce(stock_store,0) en_local, price
  from products where status='active'
  union all
  select store_id, product_id,
         case when location='bodega' then quantity else 0 end,
         case when location='bodega' then 0 else quantity end, price
  from store_stock
), p as (
  select id, reference, name, price from products
  where status='active' and case when p_producto ~ '^[0-9]+$'
    then reference = case when length(p_producto)<4 then lpad(p_producto,4,'0') else p_producto end or reference = p_producto
    else name ilike all (array(select '%'||w||'%' from regexp_split_to_table(trim(p_producto),'\s+') w)) end
  order by name limit 8
)
select p.reference codigo, p.name producto, coalesce(nullif(s.price,0),p.price)::bigint precio, t.name tienda, s.bodega, s.en_local
from p left join s on s.product_id=p.id and s.bodega+s.en_local>0
left join stores t on t.id=s.store_id
order by p.name, s.bodega+s.en_local desc nulls last
) q
$fn$;

revoke all on function public.bot_ventas_por_periodo(date, date, text) from public, anon, authenticated;
grant execute on function public.bot_ventas_por_periodo(date, date, text) to service_role;
revoke all on function public.bot_mas_vendidos(date, date, text, text) from public, anon, authenticated;
grant execute on function public.bot_mas_vendidos(date, date, text, text) to service_role;
revoke all on function public.bot_stock_bajo(text) from public, anon, authenticated;
grant execute on function public.bot_stock_bajo(text) to service_role;
revoke all on function public.bot_buscar_producto(text) from public, anon, authenticated;
grant execute on function public.bot_buscar_producto(text) to service_role;
