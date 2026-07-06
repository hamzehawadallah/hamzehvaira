ALTER TABLE public.report_facts ADD COLUMN IF NOT EXISTS duration_seconds integer NOT NULL DEFAULT 5 CHECK (duration_seconds >= 1 AND duration_seconds <= 300);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.report_facts TO authenticated;
GRANT ALL ON public.report_facts TO service_role;

ALTER TABLE public.report_facts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active facts are public" ON public.report_facts;
CREATE POLICY "Active facts are public"
  ON public.report_facts
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Super admins can manage facts" ON public.report_facts;
CREATE POLICY "Super admins can manage facts"
  ON public.report_facts
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.triggers
    WHERE trigger_name = 'update_report_facts_updated_at'
    AND event_object_table = 'report_facts'
  ) THEN
    DROP TRIGGER update_report_facts_updated_at ON public.report_facts;
  END IF;
END $$;

CREATE TRIGGER update_report_facts_updated_at
  BEFORE UPDATE ON public.report_facts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();