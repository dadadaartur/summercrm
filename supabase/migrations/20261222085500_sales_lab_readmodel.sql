-- Additive synthetic-only read model. Install on HRDNK only after scope & approval.
BEGIN;
CREATE TABLE hrdnk_sales_lab.completed_runs (
 singleton boolean primary key default true check(singleton),
 completed_through timestamptz not null, coverage_start date not null
);
ALTER TABLE hrdnk_sales_lab.completed_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hrdnk_sales_lab.completed_runs FROM PUBLIC, anon, authenticated;
CREATE INDEX sales_lab_occurrence ON hrdnk_sales_lab.events(provider,occurred_at);
CREATE FUNCTION public.hrdnk_sales_lab_mark(p_key text,p_asof timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ BEGIN
 PERFORM hrdnk_sales_lab.authorize(p_key,true);
 IF p_asof IS NULL OR p_asof>clock_timestamp()+interval '1 second' OR p_asof<now()-interval '16 days' THEN RAISE EXCEPTION 'Invalid tick';END IF;
 INSERT INTO hrdnk_sales_lab.completed_runs AS c(singleton,completed_through,coverage_start)
 VALUES(true,p_asof,(p_asof AT TIME ZONE 'Europe/Moscow')::date-14)
 ON CONFLICT(singleton) DO UPDATE SET completed_through=excluded.completed_through,coverage_start=excluded.coverage_start
 WHERE c.completed_through<excluded.completed_through;
 RETURN true;
END $$;
CREATE FUNCTION public.hrdnk_sales_lab_snapshot(p_key text,p_provider text,p_day date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$ DECLARE lo timestamptz; hi timestamptz;
BEGIN
 PERFORM hrdnk_sales_lab.authorize(p_key,false);
 IF p_provider IS NULL OR p_provider NOT IN ('bitrix24','amocrm') OR p_day IS NULL OR p_day NOT BETWEEN (now() AT TIME ZONE 'Europe/Moscow')::date-14 AND (now() AT TIME ZONE 'Europe/Moscow')::date THEN RAISE EXCEPTION 'Invalid report'; END IF;
 lo=p_day::timestamp AT TIME ZONE 'Europe/Moscow'; hi=lo+interval '8 days 3 hours';
 RETURN (SELECT jsonb_build_object('asOf',c.completed_through,'coverageStart',c.coverage_start,
 'events',(SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.received_at,e.event_id),'[]'::jsonb)
 FROM hrdnk_sales_lab.events e WHERE e.provider=p_provider AND e.received_at<=c.completed_through AND e.occurred_at>=lo AND e.occurred_at<=hi
 AND (e.occurred_at<lo+interval '1 day 1 hour' OR e.lead_id LIKE p_provider||'/'||p_day::text||'/%')))
 FROM hrdnk_sales_lab.completed_runs c WHERE c.singleton);
END $$;
REVOKE ALL ON FUNCTION public.hrdnk_sales_lab_mark(text,timestamptz),public.hrdnk_sales_lab_snapshot(text,text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.hrdnk_sales_lab_mark(text,timestamptz),public.hrdnk_sales_lab_snapshot(text,text,date) TO anon;
CREATE FUNCTION public.hrdnk_sales_lab_status(p_key text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$ BEGIN
 PERFORM hrdnk_sales_lab.authorize(p_key,false);
 RETURN (SELECT jsonb_build_object('coverageStart',c.coverage_start,'asOf',c.completed_through)
 FROM hrdnk_sales_lab.completed_runs c WHERE c.singleton);
END $$;
REVOKE ALL ON FUNCTION public.hrdnk_sales_lab_status(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.hrdnk_sales_lab_status(text) TO anon;
COMMIT;
