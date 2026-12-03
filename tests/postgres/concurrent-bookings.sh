#!/usr/bin/env bash
# NEVISTA CI ONLY: true concurrent PostgreSQL requests from two separate connections.
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

request() {
  local barber="$1"
  psql -X -v ON_ERROR_STOP=1 <<SQL
begin;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
select public.nv_book_service(
  '10000000-0000-0000-0000-000000000001'::uuid,
  '20000000-0000-0000-0000-000000000001'::uuid,
  '$barber'::uuid,
  2::smallint,
  (select id from public.nv_services
    where salon_id='10000000-0000-0000-0000-000000000001'::uuid
    and active=true order by created_at limit 1),
  '2030-01-12 16:00:00+03'::timestamptz
);
commit;
SQL
}

set +e
request '00000000-0000-0000-0000-000000000003' >"$tmp/a.log" 2>&1 &
a=$!
request '00000000-0000-0000-0000-000000000004' >"$tmp/b.log" 2>&1 &
b=$!
wait "$a"; status_a=$?
wait "$b"; status_b=$?
set -e
echo "Concurrent request exit codes: $status_a / $status_b"
if ! { { [ "$status_a" -eq 0 ] && [ "$status_b" -ne 0 ]; } || { [ "$status_a" -ne 0 ] && [ "$status_b" -eq 0 ]; }; }; then
  echo "Expected exactly one successful booking. A:" >&2; cat "$tmp/a.log" >&2
  echo "B:" >&2; cat "$tmp/b.log" >&2
  exit 1
fi

if [ "$status_a" -ne 0 ] && ! grep -Eq 'conflicting key value violates exclusion constraint|deadlock detected' "$tmp/a.log"; then
  echo "Unexpected first request failure:" >&2; cat "$tmp/a.log" >&2; exit 1
fi
if [ "$status_b" -ne 0 ] && ! grep -Eq 'conflicting key value violates exclusion constraint|deadlock detected' "$tmp/b.log"; then
  echo "Unexpected second request failure:" >&2; cat "$tmp/b.log" >&2; exit 1
fi

count="$(psql -X -A -t -v ON_ERROR_STOP=1 -c "
select count(*) from public.nv_appointments
where salon_id='10000000-0000-0000-0000-000000000001'
and chair_no=2 and starts_at='2030-01-12 16:00:00+03'::timestamptz;
")"
if [ "$count" != "1" ]; then
  echo "Expected one persisted booking on chair 2, got: $count" >&2
  exit 1
fi
echo "PASS: Two separate concurrent connections; exactly one booking persisted."
