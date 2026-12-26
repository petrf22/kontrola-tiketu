#!/usr/bin/env bash
# Sestaví webovou verzi a nahraje ji na kontrolatiketu.petrf22.cz.
#
#   nastroje/web/nasad.sh <kořen worktree s tagem> [--nanecisto]
#
# Staví se ze zadaného adresáře, ne z rozpracovaného checkoutu. Vyžaduje v něm hotové `npm ci`.
# --nanecisto sestaví, ověří certifikát a jen vypíše, co by se nahrálo.
# Proč zrovna tohle pořadí a proč nikdy --delete: backend/docs/backend.md, „Webová verze“.
set -euo pipefail

koren=$(cd "${1:?Chybí kořen worktree.}" && pwd)
nanecisto=${2:-}
[[ -z $nanecisto || $nanecisto == --nanecisto ]] || { echo "Neznámá volba $nanecisto" >&2; exit 2; }
adresa=https://kontrolatiketu.petrf22.cz
autority=${FTP_AUTORITY:-$HOME/.local/share/petrf22-ftp-ca.pem}
stroj=${FTP_STROJ:-wh54.farma.gigaserver.cz}
web="$koren/mobil/dist/web/browser"

echo "Sestavuji $(cat "$koren/VERSION")…"
(cd "$koren/mobil" && npx ng build --configuration web && VYZADUJ_WEB=1 npx vitest run test/web.test.ts)

# lftp jméno v certifikátu nekontroluje (hosting ho má na jméno stroje), proto se ověří tady.
echo QUIT | timeout 30 openssl s_client -connect ftp.petrf22.cz:21 -starttls ftp -brief \
  -verify_return_error -CAfile "$autority" -verify_hostname "$stroj" 2>&1 \
  | grep 'Verification: OK' >/dev/null || { echo 'Certifikát FTP serveru nesedí, nic se nenahrálo.' >&2; exit 1; }

docasny=$(mktemp -d)
trap 'rm -rf "$docasny"' EXIT
{
  cat <<KONEC
set cmd:fail-exit yes
set net:timeout 20
set net:max-retries 3
set ftp:ssl-force true
set ssl:ca-file $autority
set ssl:check-hostname/ftp.petrf22.cz no
open ftp.petrf22.cz
cd /kontrolatiketu.petrf22.cz
KONEC
  if [[ -n $nanecisto ]]; then
    echo "mirror -R --dry-run --exclude-glob index.html $web/ ./"
  else
    cat <<KONEC
mirror -R --exclude-glob index.html $web/ ./
put $web/index.html -o .index.html.novy
mv .index.html.novy index.html
put $koren/backend/public/.htaccess -o .htaccess.novy
mv .htaccess.novy .htaccess
KONEC
  fi
} > "$docasny/skript"
lftp -f "$docasny/skript"
[[ -z $nanecisto ]] || exit 0

# Web musí vracet přesně to, co se sestavilo, a výsledky pro aplikaci musí běžet dál.
chyba=0
for soubor in "$web"/*; do
  jmeno=$(basename "$soubor")
  curl -sSf "$adresa/$jmeno" -o "$docasny/stazeny" && cmp -s "$soubor" "$docasny/stazeny" \
    || { echo "Nesedí $jmeno" >&2; chyba=1; }
done
curl -sSf "$adresa/" -o "$docasny/stazeny" && cmp -s "$web/index.html" "$docasny/stazeny" || { echo 'Nesedí úvodní stránka' >&2; chyba=1; }
curl -sSI "$adresa/" | tr -d '\r' > "$docasny/hlavicky"
grep -i '^content-security-policy:' "$docasny/hlavicky" >/dev/null || { echo 'Chybí CSP' >&2; chyba=1; }
! grep -i '^set-cookie:' "$docasny/hlavicky" >/dev/null || { echo 'Server posílá cookie' >&2; chyba=1; }
curl -sSfI "$adresa/v1/manifest.json" | grep -i '^content-type: text/plain' >/dev/null || { echo 'Manifest výsledků nejde stáhnout jako text/plain' >&2; chyba=1; }
[[ $(curl -so /dev/null -w '%{http_code}' "$adresa/v1/") == 403 ]] || { echo '/v1/ nevrací 403' >&2; chyba=1; }
[[ $chyba == 0 ]] || exit 1
echo "Webová verze $(cat "$koren/VERSION") běží na $adresa/"
