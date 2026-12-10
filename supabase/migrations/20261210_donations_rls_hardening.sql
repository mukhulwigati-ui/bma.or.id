-- Mirrors the two policy removals already verified in production SQL Editor.
BEGIN;
DROP POLICY IF EXISTS "Enable insert for authenticated and service role" ON public.donations;
DROP POLICY IF EXISTS "Enable update for service role or status sync" ON public.donations;
COMMIT;
