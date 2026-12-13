#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:4000}"
EMAIL="brand-$(date +%s)@example.com"
PASSWORD="password123"
BRAND="Acme Apparel"

call_api() {
  local label="$1"
  local method="$2"
  local url="$3"
  local body="${4:-}"
  local token="${5:-}"

  local tmp
  tmp=$(mktemp)
  local args=(-s -o "$tmp" -w "%{http_code}" -X "$method" "$url" -H "Content-Type: application/json")
  if [ -n "$token" ]; then
    args+=(-H "Authorization: Bearer $token")
  fi
  if [ -n "$body" ]; then
    args+=(-d "$body")
  fi

  local status
  status=$(curl "${args[@]}")
  echo "=== $label ==="
  echo "Status: $status"
  cat "$tmp"
  echo ""
  echo ""
  rm -f "$tmp"
}

# 1. Register and Login
REG_OUT=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"brandName\":\"$BRAND\"}")
REG_STATUS=$(echo "$REG_OUT" | tail -n1)
REG_BODY=$(echo "$REG_OUT" | sed '$d')
echo "=== 1a. Register ==="
echo "Status: $REG_STATUS"
echo "$REG_BODY"
echo ""

LOGIN_OUT=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
LOGIN_STATUS=$(echo "$LOGIN_OUT" | tail -n1)
LOGIN_BODY=$(echo "$LOGIN_OUT" | sed '$d')
echo "=== 1b. Login ==="
echo "Status: $LOGIN_STATUS"
echo "$LOGIN_BODY"
echo ""

TOKEN=$(node -e "const d=JSON.parse(process.argv[1]); console.log(d.token);" "$LOGIN_BODY")

# 2. Create tech pack
CREATE_OUT=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/techpacks" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "name": "Merino Crewneck",
    "styleNumber": "MC-200",
    "season": "FW26",
    "garmentType": "top",
    "sizeRange": ["S", "M", "L"],
    "measurements": [
      { "pointOfMeasure": "Chest", "tolerance": "+/- 0.5 cm", "values": { "S": 48, "M": 51, "L": 54 } }
    ],
    "bom": [
      { "item": "Body Yarn", "material": "100% Merino Wool", "quantity": 400, "unit": "grams", "supplier": "WoolCo" }
    ],
    "constructionNotes": ["1x1 rib collar"]
  }')
CREATE_STATUS=$(echo "$CREATE_OUT" | tail -n1)
CREATE_BODY=$(echo "$CREATE_OUT" | sed '$d')
echo "=== 2. Create TechPack ==="
echo "Status: $CREATE_STATUS"
echo "$CREATE_BODY"
echo ""

PACK_ID=$(node -e "const d=JSON.parse(process.argv[1]); console.log(d.techPack._id);" "$CREATE_BODY")

# 3. Patch and list versions (expect 2)
call_api "3a. Patch TechPack" "PATCH" "$BASE_URL/api/techpacks/$PACK_ID" \
  '{"changeSummary":"Updated chest measurements","fields":{"measurements":[{"pointOfMeasure":"Chest","tolerance":"+/- 0.5 cm","values":{"S":49,"M":52,"L":55}}]}}' \
  "$TOKEN"

call_api "3b. List Versions (expect 2)" "GET" "$BASE_URL/api/techpacks/$PACK_ID/versions" "" "$TOKEN"

# 4. Revert to v1 (expect 3 versions)
call_api "4a. Revert to v1" "POST" "$BASE_URL/api/techpacks/$PACK_ID/revert/1" "" "$TOKEN"
call_api "4b. List Versions (expect 3)" "GET" "$BASE_URL/api/techpacks/$PACK_ID/versions" "" "$TOKEN"

# 5. Publish and fetch public link
PUB_OUT=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/techpacks/$PACK_ID/publish" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN")
PUB_STATUS=$(echo "$PUB_OUT" | tail -n1)
PUB_BODY=$(echo "$PUB_OUT" | sed '$d')
echo "=== 5a. Publish TechPack ==="
echo "Status: $PUB_STATUS"
echo "$PUB_BODY"
echo ""

PUBLIC_TOKEN=$(node -e "const d=JSON.parse(process.argv[1]); console.log(d.techPack.publicToken);" "$PUB_BODY")

call_api "5b. Fetch Public TechPack" "GET" "$BASE_URL/api/public/techpacks/$PUBLIC_TOKEN" "" ""

# 6. Post changes_requested without comment (expect 400) and with comment (expect 201)
call_api "6a. Review changes_requested without comment (expect 400)" "POST" \
  "$BASE_URL/api/public/techpacks/$PUBLIC_TOKEN/reviews" \
  '{"decision":"changes_requested","reviewerName":"Factory QA"}' ""

call_api "6b. Review changes_requested with comment (expect 201)" "POST" \
  "$BASE_URL/api/public/techpacks/$PUBLIC_TOKEN/reviews" \
  '{"decision":"changes_requested","comment":"Increase sleeve cuff tolerance by 0.5 cm","reviewerName":"Factory QA"}' ""
