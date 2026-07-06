
-- 1) preamble_questions
ALTER TABLE public.preamble_questions DROP CONSTRAINT IF EXISTS preamble_questions_key_check;
ALTER TABLE public.preamble_questions ADD COLUMN IF NOT EXISTS is_benchmark_axis boolean NOT NULL DEFAULT false;
UPDATE public.preamble_questions SET is_benchmark_axis = true WHERE key IN ('role_tier','fn_area','sector');

-- 2) assessment_attempts: relax role_tier enum to text, add context_answers
ALTER TABLE public.assessment_attempts ALTER COLUMN role_tier TYPE text USING role_tier::text;
ALTER TABLE public.assessment_attempts ADD COLUMN IF NOT EXISTS context_answers jsonb NOT NULL DEFAULT '{}'::jsonb;
UPDATE public.assessment_attempts
SET context_answers = COALESCE(context_answers, '{}'::jsonb)
  || jsonb_strip_nulls(jsonb_build_object(
       'role_tier', role_tier,
       'fn_area', fn_area,
       'sector', sector,
       'ai_exposure', ai_exposure
     ))
WHERE context_answers = '{}'::jsonb OR context_answers IS NULL;

-- 3) benchmarks
ALTER TABLE public.benchmarks ADD COLUMN IF NOT EXISTS axes_key text;
ALTER TABLE public.benchmarks ADD COLUMN IF NOT EXISTS axes jsonb;
-- backfill axes_key in sorted-key form (alphabetical): fn_area|role_tier|sector
UPDATE public.benchmarks
SET axes_key = 'fn_area=' || fn_area || '|role_tier=' || role_tier || '|sector=' || sector,
    axes = jsonb_build_object('role_tier', role_tier, 'fn_area', fn_area, 'sector', sector)
WHERE axes_key IS NULL;
ALTER TABLE public.benchmarks ALTER COLUMN role_tier DROP NOT NULL;
ALTER TABLE public.benchmarks ALTER COLUMN fn_area DROP NOT NULL;
ALTER TABLE public.benchmarks ALTER COLUMN sector DROP NOT NULL;
ALTER TABLE public.benchmarks ALTER COLUMN axes_key SET NOT NULL;
ALTER TABLE public.benchmarks DROP CONSTRAINT IF EXISTS benchmarks_version_id_role_tier_fn_area_sector_key;
ALTER TABLE public.benchmarks ADD CONSTRAINT benchmarks_version_axes_key_uniq UNIQUE (version_id, axes_key);
CREATE INDEX IF NOT EXISTS benchmarks_axes_key_idx ON public.benchmarks (axes_key);
