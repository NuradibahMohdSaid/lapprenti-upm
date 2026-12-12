-- security.sql — Supabase security and database functions for L'apprenti UPM.
-- Applied by `npm run db:setup` after the tables are created (safe to run again).
--
-- HOW ACCESS WORKS
--   * The Express server connects as the database owner (DATABASE_URL), so these rules do not
--     block it; it checks who the user is with Supabase Auth before every private action.
--   * Anyone else who reaches the Supabase API directly with the public (anon/publishable) key
--     is limited by Row Level Security (RLS) below: they can only READ the public catalogue,
--     and signed-in customers can only read THEIR OWN bookings. Everything else is denied.

-- =====================================================================
-- 1) ROW LEVEL SECURITY — on for every table (no policy = no access)
-- =====================================================================
ALTER TABLE public.admins                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_types            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packages               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meals                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.themes                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faq                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hall_hours             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays               ENABLE ROW LEVEL SECURITY;

-- =====================================================================
-- 2) DATABASE FUNCTIONS
-- =====================================================================

-- Reserve seats for an event without ever overbooking.
-- Locks the event row (FOR UPDATE) so two reservations for the same event run one after the
-- other, re-counts the seats already taken, and inserts the booking — all in one transaction.
-- Raises 'SEATS_LEFT:<n>' when there is not enough room, 'EVENT_NOT_FOUND' for a bad id.
CREATE OR REPLACE FUNCTION public.reserve_event_seats(
  p_event_id   text,
  p_guests     integer,
  p_booking_id text,
  p_ref        text,
  p_name       text,
  p_phone      text,
  p_email      text,
  p_special    text,
  p_payment    text,
  p_account    text
) RETURNS SETOF public.bookings
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  ev    public.events%ROWTYPE;
  taken integer;
BEGIN
  SELECT * INTO ev FROM public.events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND';
  END IF;

  SELECT COALESCE(SUM(b."guests"), 0) INTO taken
    FROM public.bookings b
   WHERE b."eventId" = p_event_id AND b."kind" = 'event' AND b."status" <> 'cancelled';

  IF p_guests < 1 OR taken + p_guests > ev."seats" THEN
    RAISE EXCEPTION 'SEATS_LEFT:%', GREATEST(ev."seats" - taken, 0);
  END IF;

  RETURN QUERY
  INSERT INTO public.bookings (
    "id", "ref", "kind", "status", "eventId", "eventName", "date", "time", "venue",
    "guests", "total", "special", "payment", "account",
    "customerName", "customerPhone", "customerEmail"
  ) VALUES (
    p_booking_id, p_ref, 'event', 'confirmed', ev."id", ev."title", ev."date", ev."start", ev."venue",
    p_guests, ev."price" * p_guests, COALESCE(p_special, ''), COALESCE(p_payment, 'qr'), COALESCE(p_account, ''),
    p_name, p_phone, p_email
  )
  RETURNING *;
END;
$$;

-- Admin dashboard totals in one round trip.
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS json
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT json_build_object(
    'totalBookings', (SELECT COUNT(*)::int FROM public.bookings),
    'confirmed',     (SELECT COUNT(*)::int FROM public.bookings WHERE "status" = 'confirmed'),
    'revenue',       (SELECT COALESCE(SUM("total"), 0)::float FROM public.bookings),
    'inquiries',     (SELECT COUNT(*)::int FROM public.inquiries),
    'menuItems',     (SELECT COUNT(*)::int FROM public.menu_items),
    'events',        (SELECT COUNT(*)::int FROM public.events)
  );
$$;

-- Only the server may run these functions (not the public API).
REVOKE EXECUTE ON FUNCTION public.reserve_event_seats(text, integer, text, text, text, text, text, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC;

-- =====================================================================
-- 3) SUPABASE-ONLY RULES (skipped on a plain PostgreSQL without Supabase's roles)
-- =====================================================================
DO $$
DECLARE
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    RAISE NOTICE 'Not a Supabase database: skipping API policies.';
    RETURN;
  END IF;

  -- functions: also closed to Supabase's API roles
  EXECUTE 'REVOKE EXECUTE ON FUNCTION public.reserve_event_seats(text, integer, text, text, text, text, text, text, text, text) FROM anon, authenticated';
  EXECUTE 'REVOKE EXECUTE ON FUNCTION public.admin_dashboard_stats() FROM anon, authenticated';

  -- public catalogue: read-only for everyone (the website shows it anyway); no insert/update/delete
  FOREACH t IN ARRAY ARRAY['menu_items', 'event_types', 'packages', 'meals', 'events', 'faq'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Public can read %1$s" ON public.%1$I', t);
    EXECUTE format('CREATE POLICY "Public can read %1$s" ON public.%1$I FOR SELECT TO anon, authenticated USING (true)', t);
  END LOOP;

  -- bookings: a signed-in customer can read only their own (matched by their Supabase Auth email)
  EXECUTE 'DROP POLICY IF EXISTS "Customers read own bookings" ON public.bookings';
  EXECUTE $p$
    CREATE POLICY "Customers read own bookings" ON public.bookings
      FOR SELECT TO authenticated
      USING (
        lower("account") = lower(auth.jwt() ->> 'email')
        OR lower("customerEmail") = lower(auth.jwt() ->> 'email')
      )
  $p$;

  -- admins, inquiries, messages, themes, availability_overrides, hall_hours, holidays: no policies => no API access at all
END;
$$;
