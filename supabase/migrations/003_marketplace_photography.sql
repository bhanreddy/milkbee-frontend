BEGIN;
-- Use local editorial images for unchanged listings carried over from the old pantry.
UPDATE public.products p SET img_url = '/assets/market-' || pantry.id || '.jpg'
FROM public.pantry pantry
WHERE p.id = 'pantry-' || pantry.id
  AND pantry.id IN ('ghee','paneer','curd','honey')
  AND p.img_url IS NOT DISTINCT FROM pantry.img_url
  AND p.details->>'migrationSource' = 'pantry'
  AND NOT EXISTS (SELECT 1 FROM public.product_images image WHERE image.product_id = p.id);
-- Replace sample pantry descriptions with teasers that make no sourcing or health claims.
UPDATE public.products p SET details = jsonb_build_object(
  'migrationSource','pantry',
  'teaser',CASE pantry.id
    WHEN 'ghee' THEN 'Golden ghee for everyday cooking.'
    WHEN 'paneer' THEN 'Soft paneer for curries and grills.'
    WHEN 'curd' THEN 'Set curd in a traditional clay pot.'
    WHEN 'honey' THEN 'Wildflower honey in a glass jar.'
  END)
FROM public.pantry pantry
WHERE p.id='pantry-' || pantry.id AND pantry.id IN ('ghee','paneer','curd','honey')
  AND p.details->>'migrationSource'='pantry' AND NOT (p.details ? 'teaser')
  AND p.details->>'description'=coalesce(pantry.notes,'');
COMMIT;
