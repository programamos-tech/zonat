-- Evita que dos ventas de una misma tienda queden con el mismo número de factura.
--
-- La app propone el número, pero dos cajas pueden proponer el mismo a la vez. Al
-- guardar, este trigger hace fila por tienda y prefijo y, si el número ya existe,
-- asigna el siguiente libre. Las facturas repetidas antiguas no se modifican.
--
-- Publicar primero la app que lee `invoice_number` de la venta guardada; con la
-- versión anterior, el crédito o pago quedaría con el número propuesto.

CREATE OR REPLACE FUNCTION public.ensure_unique_invoice_number()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  main_store CONSTANT uuid := '00000000-0000-0000-0000-000000000001';
  sale_store uuid := COALESCE(NEW.store_id, main_store);
  parts text[];
  seq bigint;
BEGIN
  parts := regexp_match(NEW.invoice_number, '^([A-Za-z][A-Za-z0-9]{1,5})-([0-9]{1,15})$');
  IF parts IS NULL THEN
    RETURN NEW; -- Sin número o formato antiguo (#661)
  END IF;

  -- Se libera al terminar la transacción del insert.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('invoice:' || sale_store::text || ':' || upper(parts[1]), 0)
  );

  seq := parts[2]::bigint;
  WHILE EXISTS (
    SELECT 1
    FROM public.sales s
    WHERE s.invoice_number = NEW.invoice_number
      AND (s.store_id = sale_store OR (s.store_id IS NULL AND sale_store = main_store))
  ) LOOP
    seq := seq + 1;
    NEW.invoice_number := upper(parts[1]) || '-' ||
      lpad(seq::text, greatest(5, length(seq::text)), '0');
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sales_unique_invoice_number ON public.sales;
CREATE TRIGGER sales_unique_invoice_number
  BEFORE INSERT ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_unique_invoice_number();
