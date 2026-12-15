ALTER TABLE public.bfs_products ADD COLUMN IF NOT EXISTS section text NOT NULL DEFAULT 'apps';
ALTER TABLE public.bfs_products ADD COLUMN IF NOT EXISTS edition text;
ALTER TABLE public.bfs_products ADD COLUMN IF NOT EXISTS sizes jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.bfs_products ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.bfs_products ADD COLUMN IF NOT EXISTS stock integer;
ALTER TABLE public.bfs_orders ADD COLUMN IF NOT EXISTS customer_email text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS public.bfs_profiles (
  email text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  dp_url text NOT NULL DEFAULT '',
  wishlist jsonb NOT NULL DEFAULT '[]'::jsonb,
  welcomed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bfs_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bfs_profiles_anon_all ON public.bfs_profiles;
CREATE POLICY bfs_profiles_anon_all ON public.bfs_profiles FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='bfs_products' ORDER BY ordinal_position;
