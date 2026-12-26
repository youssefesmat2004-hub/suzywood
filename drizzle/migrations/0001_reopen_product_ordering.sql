CREATE OR REPLACE FUNCTION public.create_order_with_items(_details jsonb, _items jsonb, _upfront_rate numeric, _promo_code text, _instapay_reference text, _payment_proof_path text, _delivery_area text DEFAULT NULL::text, _order_size_type text DEFAULT 'big'::text)
RETURNS TABLE(id uuid, order_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(COALESCE(_items, '[]'::jsonb)) AS item
    JOIN public.products p ON p.id = (item->>'product_id')::uuid
    WHERE p.slug = 'safetygate'
  ) THEN
    RAISE EXCEPTION 'Safety gates require a measurement booking and quotation';
  END IF;
  RETURN QUERY SELECT * FROM public.create_order_with_items_before_price_hold(
    _details, _items, _upfront_rate, _promo_code, _instapay_reference,
    _payment_proof_path, _delivery_area, _order_size_type
  );
END;
$function$;