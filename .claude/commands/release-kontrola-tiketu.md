---
description: Vydat novou verzi — povýšit VERSION a CHANGELOG, sloučit přes PR, otagovat a sestavit podepsaný AAB pro Google Play a nahrát webovou verzi
argument-hint: [X.Y.Z|major|minor|patch]
arguments: [bump]
---

Vydej novou verzi projektu. Postup je popsaný v `mobil/docs/vydani.md`, sekce „Postup vydání“ —
při rozporu platí ten dokument.

## Aktuální stav

Kořen repozitáře: !`git rev-parse --show-toplevel`
Verze: !`cat "$(git rev-parse --show-toplevel)/VERSION"`
Poslední tagy: !`git tag --list | sort -V | tail -5`
Větev a čistota stromu: !`git status -sb`
Commity od posledního tagu: !`git log $(git tag --list | sort -V | tail -1)..HEAD --oneline --no-merges 2>/dev/null || git log --oneline --no-merges`
Sekce `[Nezveřejněno]` v CHANGELOG.md: !`grep -n "Nezveřejněno" "$(git rev-parse --show-toplevel)/CHANGELOG.md" || echo "(žádná)"`
Dnešní datum: !`date +%Y-%m-%d`

## Krok 0: Předpoklady

Všechny cesty v dalších krocích jsou relativní ke kořeni repozitáře (výše). Session může stát
v podadresáři, třeba v `mobil/` — příkazy proto spouštěj s absolutní cestou nebo z kořene.

Výchozí stav: větev `main`, shodná s `origin/main` (nejdřív `git fetch`), a `git status --short`
prázdný. Když je něco rozdělaného nebo `main` neodpovídá `origin/main`, zastav se a řekni to.

`main` je na GitHubu chráněná pravidlem „Ochrana main“ — změny do ní jdou **jen přes pull
request** (schválení se nevyžaduje, CI ano). Vydání proto vzniká ve vlastní větvi:

```bash
git switch -c vydani-X.Y.Z
```

Číslo verze ve jménu větve doplň, až bude jasné (krok 1); větev se dá přejmenovat
`git branch -m vydani-X.Y.Z`.

## Krok 1: Určit novou verzi

`$bump` je buď rovnou `X.Y.Z`, nebo `major`/`minor`/`patch`. Když je prázdný, navrhni podle
povahy commitů od posledního tagu a zeptej se.

Verze pod `1.0.0` znamená, že aplikace míří na uzavřený test. Přechod na `1.0.0` je
rozhodnutí uživatele, nedělej ho sám.

## Krok 2: CHANGELOG.md

Sekci `## [Nezveřejněno]` přejmenuj na `## [X.Y.Z] – <dnešní datum>`. Když žádná není, sepiš
položky z commitů od posledního tagu — ale **uživatelsky**, ne přepisem commit zpráv: co
člověk uvidí, ne co se změnilo v kódu.

Pravidla formátu jsou v hlavičce `CHANGELOG.md`. Podstatné: každá položka na jednom řádku
a suffix `(aplikace)`, `(jádro)`, `(backend)` nebo `(build)` podle toho, čeho se změna týká.

## Krok 3: Generované soubory

```bash
echo "X.Y.Z" > VERSION
node nastroje/verze/sync.mjs
git diff --stat
```

Musí se změnit právě těch šest generovaných souborů (`mobil/package.json`,
`mobil/package-lock.json`, `mobil/android/app/build.gradle`, `mobil/src/app/data/verze.generated.ts`,
`backend/src/Verze.php`, řádek verze v `README.md`) plus `VERSION` a `CHANGELOG.md`.
**Cokoli navíc — zastav se a zeptej.**

## Krok 4: Kontrola

```bash
(cd mobil && npm test && npm run typecheck)
(cd backend && composer test && composer phpstan)
node --test 'nastroje/**/*.test.mjs'
```

Všechno musí projít. `soukromi.test.ts` je tu ta podstatná část — hlídá akceptační kritéria
ze zadání.

## Krok 5: Commit

```bash
git commit -am 'Vydat X.Y.Z'
```

Tag zatím **ne** — vzniká až po sloučení PR (krok 6), aby nikdy neukazoval na commit, který
v `main` není.

## Krok 6: ZASTAVIT SE a zeptat na PR, merge a tag

Shrň: novou verzi, `versionCode`, commity ve větvi. Zeptej se, jestli větev pushnout, založit
PR, po zeleném CI ho sloučit a pushnout tag. **Bez výslovného souhlasu nic z toho nedělej.**

```bash
git push -u origin vydani-X.Y.Z
gh pr create --base main --title 'Vydat X.Y.Z' --body '…'   # tělo končí řádkem o Claude Code
gh pr checks <číslo> --watch                                # všechny joby musí projít
gh pr merge <číslo> --merge --delete-branch                 # merge commit, NE rebase ani squash
```

**Jen merge commit.** Rebase i squash na GitHubu vytvoří nové hashe, takže commit „Vydat
X.Y.Z“, který prošel testy, by v `main` nebyl a tag by na něj ukazoval mimo historii `main`.

Po sloučení přepni zpět na `main` a tag dej na commit „Vydat X.Y.Z“ — ten, co prošel testy
a je díky merge commitu součástí `main`:

```bash
git switch main && git fetch --prune && git merge --ff-only origin/main
git branch -d vydani-X.Y.Z
git merge-base --is-ancestor <hash Vydat X.Y.Z> origin/main   # musí projít
git tag -a vX.Y.Z <hash Vydat X.Y.Z> -m 'Verze X.Y.Z'
git push origin vX.Y.Z
```

Když CI na PR spadne, oprav to commitem do téže větve a kroky 4 a 6 zopakuj.

## Krok 7: Sestavit AAB z tagu

Stavět se musí z tagu a v odděleném worktree, ne z hlavního checkoutu:

```bash
WORKDIR=$(mktemp -d -t kontrola-tiketu-vX.Y.Z-XXXX)
git worktree add "$WORKDIR" vX.Y.Z
cp mobil/android/local.properties "$WORKDIR/mobil/android/"
cd "$WORKDIR/mobil" && npm ci
export ANDROID_HOME=$HOME/Android/Sdk JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
npx ng build && npx cap sync android
cd android
./gradlew :app:publishableBundle    # AAB pro Play
./gradlew :app:publishableApk       # APK na vyzkoušení na telefonu
```

**Zvlášť, ne najednou** — rozdělení APK podle architektur se se sestavením bundlu nesnese
a build se v takovém případě zastaví už v konfiguraci. Viz `mobil/docs/vydani.md`, „Past: AAB
a rozdělená APK se nesnesou“.

`local.properties` se negituje — bez zkopírování build spadne na chybějící `sdk.dir`.
`publishableBundle` bez podpisového klíče selže; to je záměr, viz `mobil/docs/vydani.md`.

Artefakt ulož mimo worktree a worktree ukliď:

```bash
mkdir -p ~/releases/kontrola-tiketu/vX.Y.Z
cp "$WORKDIR/mobil/android/app/build/outputs/bundle/release/app-release.aab" ~/releases/kontrola-tiketu/vX.Y.Z/
cp "$WORKDIR/mobil/android/app/build/outputs/apk/release/app-arm64-v8a-release.apk" ~/releases/kontrola-tiketu/vX.Y.Z/
```

Worktree ještě nech, staví se z něj i web.

### Webová verze

Hned po AAB nahraj webovou verzi ze stejného tagu — **automaticky, bez dalšího ptaní**; uživatel
to tak chce (26. 12. 2026) a platí to jen pro web a jen při vydání:

```bash
nastroje/web/nasad.sh "$WORKDIR"    # z kořene repozitáře; sestaví, ověří certifikát, nahraje, zkontroluje
git worktree remove "$WORKDIR"
```

Když skript selže, nic neobcházej (hlavně ne ověření certifikátu), napiš, co selhalo a co na serveru
zůstalo, a pokračuj dalším krokem. AAB na webu nezávisí.

## Krok 8: Poznámky k vydání pro Google Play

Sepiš text do pole *Poznámky k vydání* podle `mobil/docs/vydani.md`, „Poznámky k vydání pro
Google Play“: položky `(aplikace)` z `CHANGELOG.md` od předchozího tagu, přepsané pro uživatele,
vykání, odrážky `•`, obalené `<cs-CZ>` a `</cs-CZ>`, **nejvýš 500 znaků** (spočítej, neodhaduj).
Ulož ho do `~/releases/kontrola-tiketu/vX.Y.Z/poznamky-k-vydani.txt`.

## Krok 9: Shrnutí

Vypiš verzi, `versionCode`, cestu k `.aab`, jestli se nahrála webová verze, **celé poznámky k vydání v bloku kódu** (ať jdou
zkopírovat) s počtem znaků a od které verze počítají, a připomeň, co musí udělat člověk ručně:

- projít kontrolní seznam v `mobil/docs/vydani.md`,
- nahrát AAB do Play Console a vložit poznámky k vydání — když se některá verze od předchozího
  tagu do Play nenahrála, říct si o rozšíření poznámek,
- **do Play Console se nepřihlašuj a nic tam nenahrávej sám.**
