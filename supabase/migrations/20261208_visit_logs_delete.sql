-- Admin telemetry: let the admin screen's DEL button actually remove rows.
-- Run once in the Supabase SQL editor.
-- Note: like the other cik_* policies this is open to the anon key (the admin screen is gated client-side only).

DROP POLICY IF EXISTS "cik_visit_logs_public_delete" ON public.cik_visit_logs;
CREATE POLICY "cik_visit_logs_public_delete" ON public.cik_visit_logs FOR DELETE TO anon, authenticated USING (true);
