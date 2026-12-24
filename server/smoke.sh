#!/usr/bin/env bash
# Post-deploy smoke test. Exercises auth, per-account isolation, validation,
# push registration and the injected PWA head against a RUNNING instance.
#
#   BASE=http://localhost:8080 SIGNUP_CODE=localtest ./server/smoke.sh
#
# It creates two throwaway accounts, so point it at a scratch instance rather
# than the one holding your real schedule.
set -u

BASE=${BASE:-http://localhost:8080}
CODE=${SIGNUP_CODE:-localtest}
SUFFIX=$$   # keep usernames unique across runs

# Random throwaway passwords. Never hardcode these: if the script is ever
# pointed at a live instance it would otherwise create real accounts whose
# passwords are published in this repo.
PW_A=$(head -c 18 /dev/urandom | base64 | tr -d '/+=')
PW_B=$(head -c 18 /dev/urandom | base64 | tr -d '/+=')

# Hard dependencies. `field` below shells out to node, and without it every
# JSON assertion quietly compares an empty string: 14 false failures on a
# healthy instance, and a false PASS for any check that expects an empty value.
# Fail loudly instead of reporting nonsense.
for dep in curl node; do
  command -v "$dep" >/dev/null 2>&1 || {
    echo "smoke.sh needs '$dep' on PATH. Run it where node is available, e.g.:" >&2
    echo "  docker compose exec boodays sh -c 'BASE=http://localhost:8080 SIGNUP_CODE=... sh /app/server/smoke.sh'" >&2
    exit 2
  }
done

A_JAR=$(mktemp); B_JAR=$(mktemp)
trap 'rm -f "$A_JAR" "$B_JAR"' EXIT
pass=0; fail=0

ck() {
  if [ "$2" = "$3" ]; then printf '  ok   %s\n' "$1"; pass=$((pass+1))
  else printf '  FAIL %s\n         got      %s\n         expected %s\n' "$1" "$2" "$3"; fail=$((fail+1)); fi
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
# Minimal JSON field reader so this has no jq dependency.
field() { node -e "
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
  try{const j=JSON.parse(s);console.log(eval('j$1'));}catch(e){console.log('PARSE_ERR');}});"; }

echo "--- health ---"
ck "health ok"        "$(curl -s $BASE/api/health | field '.ok')"   "true"
ck "push configured"  "$(curl -s $BASE/api/health | field '.push')" "true"

echo "--- unauthenticated access refused ---"
ck "schedule → 401" "$(code $BASE/api/schedule)" "401"
ck "habits   → 401" "$(code $BASE/api/habits)"   "401"
# Unknown routes also return 401 while unauthenticated, by design: it keeps
# anonymous callers from enumerating which endpoints exist.
ck "unknown route → 401 when anonymous" "$(code $BASE/api/nope)" "401"

echo "--- signup code is enforced ---"
ck "wrong code → 403" "$(code -X POST -H 'Content-Type: application/json' \
  -d '{"username":"intruder","password":"longenough1","code":"definitely-wrong"}' $BASE/api/auth/register)" "403"
ck "short password → 400" "$(code -X POST -H 'Content-Type: application/json' \
  -d "{\"username\":\"shorty$SUFFIX\",\"password\":\"abc\",\"code\":\"$CODE\"}" $BASE/api/auth/register)" "400"

echo "--- two accounts ---"
curl -s -c $A_JAR -X POST -H 'Content-Type: application/json' \
  -d "{\"username\":\"smokeA$SUFFIX\",\"password\":\"$PW_A\",\"code\":\"$CODE\"}" $BASE/api/auth/register >/dev/null
curl -s -c $B_JAR -X POST -H 'Content-Type: application/json' \
  -d "{\"username\":\"smokeB$SUFFIX\",\"password\":\"$PW_B\",\"code\":\"$CODE\",\"tz\":\"Europe/London\"}" $BASE/api/auth/register >/dev/null
ck "A is logged in" "$(curl -s -b $A_JAR $BASE/api/auth/me | field '.user.username')" "smokeA$SUFFIX"
ck "unknown route → 404 when authenticated" "$(code -b $A_JAR $BASE/api/nope)" "404"

echo "--- new accounts are seeded ---"
ck "7 weekday entries" "$(curl -s -b $A_JAR $BASE/api/schedule | field '.weekday.length')" "7"
ck "5 habits"          "$(curl -s -b $A_JAR $BASE/api/habits   | field '.habits.length')"  "5"

echo "--- time validation ---"
ck "rejects 99:99"      "$(code -b $A_JAR -X PUT -H 'Content-Type: application/json' \
  -d '{"dayType":"weekday","entries":[{"id":"x","time":"99:99","label":"bad"}]}' $BASE/api/schedule)" "400"
ck "rejects duplicate ids" "$(code -b $A_JAR -X PUT -H 'Content-Type: application/json' \
  -d '{"dayType":"weekday","entries":[{"id":"x","time":"08:00","label":"a"},{"id":"x","time":"09:00","label":"b"}]}' $BASE/api/schedule)" "400"
ck "normalises 7:30 → 07:30" "$(curl -s -b $A_JAR -X PUT -H 'Content-Type: application/json' \
  -d '{"dayType":"weekday","entries":[{"id":"n1","time":"7:30","label":"normalised"}]}' $BASE/api/schedule | field '.weekday[0].time')" "07:30"

echo "--- isolation ---"
curl -s -b $A_JAR -X PUT -H 'Content-Type: application/json' \
  -d '{"dayType":"weekday","entries":[{"id":"a1","time":"04:00","label":"A-only-marker"}]}' $BASE/api/schedule >/dev/null
ck "A sees 1 entry"            "$(curl -s -b $A_JAR $BASE/api/schedule | field '.weekday.length')" "1"
ck "B still has its own 7"     "$(curl -s -b $B_JAR $BASE/api/schedule | field '.weekday.length')" "7"
ck "B never sees A's marker"   "$(curl -s -b $B_JAR $BASE/api/schedule | grep -c 'A-only-marker')" "0"

# The theme toggle is gone, but sw.js serves a cached shell: a phone that has
# not reloaded still PUTs a palette from the old bundle. That must not 404.
ck "A tz is set"                 "$(curl -s -b $A_JAR $BASE/api/settings | field '.tz')" "America/New_York"
# B registers in a different zone on purpose: asserting the default would pass
# even if the server handed B account A's settings row.
ck "B tz is its own"             "$(curl -s -b $B_JAR $BASE/api/settings | field '.tz')" "Europe/London"
ck "stale palette PUT tolerated" "$(code -b $A_JAR -X PUT -H 'Content-Type: application/json' -d '{"palette":"october"}' $BASE/api/settings)" "200"

echo "--- calendar ---"
put() { local jar=$1 path=$2 data=$3; shift 3; curl -s -b $jar -X PUT -H 'Content-Type: application/json' -d "$data" "$@" $BASE/api/calendar/$path; }
status() { put "$@" -o /dev/null -w '%{http_code}'; }
ck "calendar → 401 when anonymous" "$(code $BASE/api/calendar)" "401"
ck "starts empty"            "$(curl -s -b $A_JAR $BASE/api/calendar | field '.events.length')" "0"
ck "saves an event, 7:30 → 07:30" "$(put $A_JAR events/e1 '{"event":{"date":"2027-02-01","time":"7:30","title":"A-only-event","remind":60}}' | field '.event.time')" "07:30"
ck "same id edits in place"  "$(status $A_JAR events/e1 '{"event":{"date":"2027-02-02","time":null,"title":"A-only-event","remind":null}}')" "200"
ck "still one event"         "$(curl -s -b $A_JAR $BASE/api/calendar | field '.events.length')" "1"
ck "the edit stuck"          "$(curl -s -b $A_JAR $BASE/api/calendar | field '.events[0].date')" "2027-02-02"
ck "rejects Feb 30"          "$(status $A_JAR events/e2 '{"event":{"date":"2027-02-30","title":"x"}}')" "400"
ck "rejects 99:99"           "$(status $A_JAR events/e2 '{"event":{"date":"2027-02-01","time":"99:99","title":"x"}}')" "400"
ck "rejects an odd reminder" "$(status $A_JAR events/e2 '{"event":{"date":"2027-02-01","title":"x","remind":7}}')" "400"
ck "sticks a sticker"        "$(status $A_JAR stickers/2027-02-01 '{"sticker":"candle"}')" "200"
ck "rejects unknown sticker" "$(status $A_JAR stickers/2027-02-01 '{"sticker":"nope"}')" "400"
ck "sticker is there"        "$(curl -s -b $A_JAR $BASE/api/calendar | field '.stickers["2027-02-01"]')" "candle"
ck "B sees no events"        "$(curl -s -b $B_JAR $BASE/api/calendar | field '.events.length')" "0"
ck "B cannot delete A's"     "$(curl -s -o /dev/null -b $B_JAR -X DELETE $BASE/api/calendar/events/e1; curl -s -b $A_JAR $BASE/api/calendar | field '.events.length')" "1"
ck "peels the sticker off"   "$(status $A_JAR stickers/2027-02-01 '{"sticker":null}'; curl -s -b $A_JAR $BASE/api/calendar | field '.stickers["2027-02-01"]')" "200undefined"
ck "A deletes its event"     "$(curl -s -o /dev/null -b $A_JAR -X DELETE $BASE/api/calendar/events/e1; curl -s -b $A_JAR $BASE/api/calendar | field '.events.length')" "0"

echo "--- push registration ---"
ck "vapid key served"   "$(curl -s -b $A_JAR $BASE/api/push/key | field '.key.length')" "87"
ck "test w/ 0 devices → 409" "$(code -b $A_JAR -X POST $BASE/api/push/test)" "409"
ck "malformed sub → 400" "$(code -b $A_JAR -X POST -H 'Content-Type: application/json' \
  -d '{"subscription":{"endpoint":"x"}}' $BASE/api/push/subscribe)" "400"

echo "--- session lifecycle ---"
curl -s -b $A_JAR -c $A_JAR -X POST $BASE/api/auth/logout >/dev/null
ck "logged out"          "$(curl -s -b $A_JAR $BASE/api/auth/me | field '.user')" "null"
ck "wrong password → 401" "$(code -X POST -H 'Content-Type: application/json' \
  -d "{\"username\":\"smokeA$SUFFIX\",\"password\":\"wrong\"}" $BASE/api/auth/login)" "401"
ck "re-login → 200"      "$(code -c $A_JAR -X POST -H 'Content-Type: application/json' \
  -d "{\"username\":\"smokeA$SUFFIX\",\"password\":\"$PW_A\"}" $BASE/api/auth/login)" "200"
ck "data survived"       "$(curl -s -b $A_JAR $BASE/api/schedule | field '.weekday[0].label')" "A-only-marker"

echo "--- static app + injected PWA head ---"
ck "GET / → 200"              "$(code $BASE/)" "200"
ck "manifest link injected"   "$(curl -s $BASE/ | grep -c 'rel="manifest"')" "1"
ck "apple meta injected"      "$(curl -s $BASE/ | grep -c 'apple-mobile-web-app-capable')" "1"
ck "sw registration injected" "$(curl -s $BASE/ | grep -c 'serviceWorker.register')" "1"
ck "manifest is standalone"   "$(curl -s $BASE/manifest.json | field '.display')" "standalone"
ck "sw.js no-cache"           "$(curl -sI $BASE/sw.js | grep -ci 'cache-control: no-cache')" "1"
ck "icon-192 → 200"           "$(code $BASE/icon-192.png)" "200"
ck "SPA fallback → 200"       "$(code $BASE/some/deep/route)" "200"
# A missing asset must 404, not fall through to the SPA shell. Otherwise a
# stale cached client asking for its old bundle gets HTML with a 200 and tries
# to execute it as JavaScript, which fails silently and is maddening to debug.
ck "missing bundle → 404"     "$(code $BASE/_expo/static/js/web/index-GONE.js)" "404"
ck "missing png → 404"        "$(code $BASE/sprites/nope.png)" "404"

echo
echo "$pass passed, $fail failed"
[ $fail -eq 0 ]
