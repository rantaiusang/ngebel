-- Jalankan di SQL Editor lalu cocokkan dengan objek F di index.html (bagian "Pemetaan kolom").
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name in ('ngebel_announcements','ngebel_events','ngebel_weather_cache')
order by table_name, ordinal_position;

-- Pastikan pengunjung (anon) hanya boleh SELECT:
select tablename, policyname, cmd, roles, qual
from pg_policies
where schemaname = 'public' and tablename in ('ngebel_announcements','ngebel_events','ngebel_weather_cache','business_profiles');
