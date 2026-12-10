-- Create the user's portfolio table without deleting existing data.
CREATE TABLE IF NOT EXISTS public.portfolio_holdings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  coin_id TEXT NOT NULL,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  avg_price NUMERIC NOT NULL CHECK (avg_price >= 0),
  purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_portfolio_holdings_updated_at ON public.portfolio_holdings;
CREATE TRIGGER update_portfolio_holdings_updated_at
  BEFORE UPDATE ON public.portfolio_holdings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.portfolio_holdings ENABLE ROW LEVEL SECURITY;

-- Table privileges and RLS policies are separate checks. Keep access limited
-- to authenticated users; the policies below restrict them to their own rows.
REVOKE ALL ON TABLE public.portfolio_holdings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.portfolio_holdings TO authenticated;

DROP POLICY IF EXISTS "Users can view their own holdings" ON public.portfolio_holdings;
CREATE POLICY "Users can view their own holdings"
  ON public.portfolio_holdings FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "Users can insert their own holdings" ON public.portfolio_holdings;
CREATE POLICY "Users can insert their own holdings"
  ON public.portfolio_holdings FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "Users can update their own holdings" ON public.portfolio_holdings;
CREATE POLICY "Users can update their own holdings"
  ON public.portfolio_holdings FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.jwt() ->> 'sub'))
  WITH CHECK (user_id = (SELECT auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "Users can delete their own holdings" ON public.portfolio_holdings;
CREATE POLICY "Users can delete their own holdings"
  ON public.portfolio_holdings FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.jwt() ->> 'sub'));

CREATE INDEX IF NOT EXISTS idx_portfolio_holdings_user_id
  ON public.portfolio_holdings(user_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_holdings_symbol
  ON public.portfolio_holdings(symbol);
