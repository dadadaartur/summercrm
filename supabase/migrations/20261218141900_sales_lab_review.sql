BEGIN;
CREATE SCHEMA hrdnk_sales_lab;
REVOKE ALL ON SCHEMA hrdnk_sales_lab FROM PUBLIC,anon,authenticated;
CREATE TABLE hrdnk_sales_lab.control (
 only_row boolean PRIMARY KEY DEFAULT true CHECK(only_row), enabled boolean NOT NULL DEFAULT false,
 reader_hash text NOT NULL CHECK(reader_hash ~ '^[0-9a-f]{64}$'),
 writer_hash text NOT NULL CHECK(writer_hash ~ '^[0-9a-f]{64}$'),
 CHECK(reader_hash<>writer_hash));
CREATE TABLE hrdnk_sales_lab.events (
 event_id text PRIMARY KEY,provider text NOT NULL CHECK(provider IN ('bitrix24','amocrm')),
 account_id text GENERATED ALWAYS AS ('sales-lab-'||provider) STORED,
 employee_id text NOT NULL CHECK(employee_id IN ('A','B','C')),
 lead_id text NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('lead.created','email.sent','call.completed','deal.won','qa.scored','survey.invited','survey.responded')),
 occurred_at timestamptz NOT NULL, received_at timestamptz NOT NULL,
 source_kind text NOT NULL CHECK(source_kind IN ('crm','telephony','quality','survey')),
 details jsonb NOT NULL,
 CHECK(received_at>=occurred_at), CHECK(length(event_id)<=200), CHECK(length(lead_id)<=200),
 CHECK(event_id LIKE provider||'/%'),CHECK(lead_id LIKE provider||'/%'),CHECK(octet_length(details::text)<=3500));
CREATE INDEX sales_lab_recent ON hrdnk_sales_lab.events(provider,received_at,event_id);
ALTER TABLE hrdnk_sales_lab.control ENABLE ROW LEVEL SECURITY;
ALTER TABLE hrdnk_sales_lab.events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA hrdnk_sales_lab FROM PUBLIC,anon,authenticated;

CREATE FUNCTION hrdnk_sales_lab.authorize(p_key text,p_write boolean) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
BEGIN
 IF p_key IS NULL OR p_key !~ '^[A-Za-z0-9_-]{32,100}$' OR NOT EXISTS(
  SELECT FROM hrdnk_sales_lab.control c WHERE c.enabled AND encode(sha256(convert_to(p_key,'UTF8')),'hex')=CASE WHEN p_write THEN c.writer_hash ELSE c.reader_hash END)
 THEN RAISE EXCEPTION 'Sales lab disabled or invalid key' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION hrdnk_sales_lab.authorize(text,boolean) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.hrdnk_sales_lab_read(p_key text,p_provider text,p_from timestamptz,p_after text DEFAULT '',p_limit integer DEFAULT 100,p_type text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 PERFORM hrdnk_sales_lab.authorize(p_key,false);
 IF p_provider NOT IN ('bitrix24','amocrm') OR p_from<now()-interval '16 days' OR p_from>now() OR p_limit NOT BETWEEN 1 AND 251 THEN RAISE EXCEPTION 'Invalid read window' USING ERRCODE='22023'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.received_at,e.event_id),'[]'::jsonb) FROM
  (SELECT * FROM hrdnk_sales_lab.events e WHERE e.provider=p_provider AND (e.received_at,e.event_id)>(p_from,p_after) AND (p_type IS NULL OR e.event_type=p_type) ORDER BY e.received_at,e.event_id LIMIT p_limit) e);
END $$;

CREATE FUNCTION public.hrdnk_sales_lab_append(p_key text,p_events jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE n integer;
BEGIN
 PERFORM hrdnk_sales_lab.authorize(p_key,true);
 IF jsonb_typeof(p_events) IS DISTINCT FROM 'array' OR jsonb_array_length(p_events)>200 THEN RAISE EXCEPTION 'Invalid event batch' USING ERRCODE='22023'; END IF;
 INSERT INTO hrdnk_sales_lab.events(event_id,provider,employee_id,lead_id,event_type,occurred_at,received_at,source_kind,details)
 SELECT x.event_id,x.provider,x.employee_id,x.lead_id,x.event_type,x.occurred_at,x.received_at,x.source_kind,x.details
 FROM jsonb_to_recordset(p_events) AS x(event_id text,provider text,employee_id text,lead_id text,event_type text,occurred_at timestamptz,received_at timestamptz,source_kind text,details jsonb)
 WHERE x.received_at<=now() AND x.received_at>now()-interval '16 days'
 ON CONFLICT(event_id) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;

CREATE FUNCTION public.hrdnk_sales_lab_watermark(p_key text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 PERFORM hrdnk_sales_lab.authorize(p_key,true);
 RETURN (SELECT jsonb_build_object('received_at',e.received_at,'event_id',e.event_id) FROM hrdnk_sales_lab.events e ORDER BY received_at DESC,event_id DESC LIMIT 1);
END $$;
REVOKE ALL ON FUNCTION public.hrdnk_sales_lab_read(text,text,timestamptz,text,integer,text),public.hrdnk_sales_lab_append(text,jsonb),public.hrdnk_sales_lab_watermark(text) FROM PUBLIC,anon,authenticated;
-- Separate machine keys and SECURITY DEFINER scopes, no HRDNK login or general service-role key.
GRANT EXECUTE ON FUNCTION public.hrdnk_sales_lab_read(text,text,timestamptz,text,integer,text),public.hrdnk_sales_lab_append(text,jsonb),public.hrdnk_sales_lab_watermark(text) TO anon;
COMMIT;
