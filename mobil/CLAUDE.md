# CLAUDE.md — mobilní aplikace

Angular 22 + Capacitor 8. Samostatný projekt: vlastní `package.json`, lockfile a testy.
**Nečte ani neimportuje nic mimo `mobil/`** — výsledky zná jen z backendu (stažením) nebo ze
souboru (importem). Společná pravidla repozitáře jsou v kořenovém `CLAUDE.md`.

## Ověřené příkazy

```bash
npm install          # po instalaci je potřeba npm approve-scripts esbuild
npm test             # vitest, 768 testů (jádro, OCR, soukromí aplikace, síť, tok dat, web)
npm run test:angular -- --watch=false   # 143 testů obrazovek (seznam, detail, formulář, výsledky)
npm run typecheck    # tsc strict nad knihovnami a testy
npx ng serve         # vývoj v prohlížeči
npx ng build         # aplikace do dist/ (webDir Capacitoru)
npx ng build --configuration web   # webová verze do dist/web/ (viz „Webová verze“)

export ANDROID_HOME=$HOME/Android/Sdk JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
npx cap sync android
cd android && ./gradlew :app:assembleDebug
./gradlew :app:connectedDebugAndroidTest   # v android/: síťový allowlist, zařízení nebo emulátor s internetem
```

Emulátor: AVD `Medium_Phone` (API 36, x86_64), bez okna
`$ANDROID_HOME/emulator/emulator -avd Medium_Phone -no-window -no-audio -no-snapshot-save`.

## Struktura

```
knihovny/jadro/src/    model.ts, validace.ts, koncoveCislice.ts, slucovani.ts,
                       eurojackpot.ts, sportka.ts, sance.ts, extra6.ts,
                       euromiliony.ts, eurosance.ts, vyhodnoceni.ts,
                       rozsah.ts (virtuální tiket, překryvy), bilance.ts,
                       cenik.ts (cena tiketu podle ceníku)
knihovny/ocr/src/      radky.ts (párování podle rámečků), cisla.ts, tiket.ts, carovyKod.ts
src/app/data/          import.ts, stahovani.ts, uloziste.ts, stav.ts, tokeny.ts, kontrola.ts,
                       zobrazeniTahu.ts (prohlížení vylosovaných čísel a výher),
                       docasnyTiket.ts (tiket jen ke kontrole, jen v paměti)
src/app/obrazovky/     seznam.ts, prehled.ts + kolac.ts, novy-tiket.ts, sken.ts, sken-cisel.ts,
                       detail.ts, import-vysledku.ts + tahy.ts, vyhry-tahu.ts (tabulky výher
                       sdílené Výsledky losování a detailem), o-aplikaci.ts
test/                  testy aplikace; fixtures/ má ukázkový balík od backendu
android/               nativní projekt, zatvrzený manifest
docs/                  vydani.md (podpis, Play, postup vydání), ocr-a-carovy-kod.md,
                       zasady-ochrany-osobnich-udaju.md
```

Knihovny `jadro` a `ocr` nejsou npm balíky. Aplikace i testy je vidí přes aliasy
`@kontrola-tiketu/jadro` a `@kontrola-tiketu/ocr` — `paths` v `tsconfig.json` a `resolve.alias`
ve `vitest.config.ts`. Knihovny mají přísnější tsconfig (`tsconfig.knihovny.json`).

Jádro je čistá knihovna: bez UI, bez I/O, bez sítě, bez závislostí. Hlídá to
`knihovny/jadro/test/bezIO.test.ts` — když do `src/` přidáš import z `node:`, `fetch`,
`document`, `@angular` nebo cizí balík, test spadne. To je záměr, ne překážka.

Ukázkový balík `test/fixtures/vysledky-2026-35-az-37.json` je skutečný výstup backendu
a zároveň smlouva o formátu. Sazby Extra 6 berou testy jádra z něj. `test/tiketyUzivatele.test.ts`
ověřuje sedm skutečných tiketů uživatele (se svolením, skutečná čísla) proti výhře vyplacené
prodejnou; výsledky má z výřezu `fixtures/vysledky-2026-38-az-40.json`.

## Ověřené na skutečném telefonu

Xiaomi 14T Pro, Android 16, 9. 9. 2026:

- instalace release buildu s R8 (tehdy s jediným oprávněním `CAMERA`),
- otevření šifrované databáze (`Database keying operation returned:0`),
- **jedna fotka** dá šest sloupců, euročísla, `Extra 6`, cenu i sériové číslo z čárového kódu,
- sériové číslo sedí na to vytištěné na tiketu,
- import výsledků a vyhodnocení proti reálným tahům,
- dočasný snímek žije půl sekundy a maže se i při chybě.

Verze 0.2.0 z Google Play, 14. 9. 2026: stažení výsledků přes allowlist, fotka a čárový kód bez
`datatransport`, dva tikety Eurojackpotu. Rozpoznávání potřebovalo víc fotek a nepřečetlo datum
ani slepená euročísla — viz `docs/ocr-a-carovy-kod.md`, „Ostré použití z Play“.

Na telefonu běží **release build s R8**. Ladicí build do 1.2.2 vypisoval přes bridge Capacitoru
do logcatu argumenty i výsledky volání pluginů — heslo databáze, obsah tiketu i bajty kódu
s číslem klubové karty. Od 29. 11. 2026 to vypíná `loggingBehavior: 'none'` v
`capacitor.config.ts` (hlídá `test/soukromi.test.ts`); na zařízení to ověřené zatím není.

Snímání je sjednocené: **jedna fotka dá čísla, `Extra 6` i sériové číslo z kódu**
(`readBarcodesFromImage` vrací tentýž typ `Barcode` včetně `bytes`). Obrazovka „Jen kód“
zůstává pro případ, že fotka kód nezachytí nebo uživatel nechce pořizovat snímek vůbec.

Podoba všech tří tiketů je ověřená na fotkách ze 14. 9. 2026 (`docs/ocr-a-carovy-kod.md`,
„Jak tikety vypadají“): `Extra 6:`, `Šance:`, `Eurošance:`; Euromiliony tisknou `SLOSOVÁNÍ: 4`
bez závorky se dny a před číslem z druhého osudí pomlčku. Na telefonu je ale ověřený jen
Eurojackpot. Přepisy tiketů pro testy jsou v `knihovny/ocr/test/tiketyZFotek.ts`.

**Hru aplikace pozná sama** (`knihovny/ocr/src/hra.ts`): každý signál — bajt hlavičky kódu,
popisek doplňkové hry, logo, dny v hlavičce, pomlčka ve sloupci — zužuje množinu her a rozhodne
se, jen když zbude jedna. Rozpor se nedomýšlí, uživatel pak hru zvolí po fotce. Pozor na reklamu
`EXTRA ŠANCE NA VÝHRU S ALLWYN KLUBEM.` nahoře na **všech** tiketech — nesmí projít jako Šance.

**Pozor u čtení částek:** skládání řádků podle rámečků může cenu spojit s okolím, takže se
nesmí kotvit na konec řádku. Zároveň částka nesmí začít uprostřed jiného čísla — jinak
z `07.09.2026 400 Kč` vyjde 2 026 400.

**Instalace přes `adb install` na Xiaomi** projde jen u ladicího buildu; release blokuje
HyperOS (`INSTALL_FAILED_USER_RESTRICTED`) a je nutné ho otevřít ve správci souborů. Play
Protect navíc u velkých APK vypršel — proto jsou APK rozdělené podle architektur
(arm64-v8a ~25 MB).

## Virtuální tiket a přehled

Tiket s vyplněným `kontrola` (rozsah od–do, `do: null` = bez konce) je **virtuální**: kontroluje
se na všechna slosování v rozsahu podle dnů tiketu, ne podle `slosovani.pocet`. Údaje z papíru
zůstávají beze změny. Pole je nepovinné, aby tikety uložené dřív platily bez migrace. Vsazeno
je `cenaZaSlosovaniKc × počet zkontrolovaných slosování`; když je `cenaZaSlosovaniKc` `null`,
počítá se každé slosování podle ceníku platného v jeho den (`knihovny/jadro/src/cenik.ts`).
Rozsah shodný s papírem se neukládá (`sestavKontrolu` v `data/kontrola.ts`).

## Řazení seznamu

Tikety se řadí podle slosování, ne podle uložení (`seradPodleSlosovani` v `data/zobrazeniTiketu.ts`):
nahoře čekající od nejbližšího příštího slosování, pod nimi odlosované od nejnovějšího. Dnešní
slosování čeká, dokud k němu není tah. Při seskupení podle názvu platí pořadí uvnitř skupin.
Dnešek se bere ze signálu `Stav.ted`, který se obnoví po návratu do aplikace — `dnesniDatum()` bez
něj by v `computed` zůstal včerejší.

## Nejbližší slosování

Blok „Na nejbližší slosování“ (`obrazovky/nejblizsi-vyhry.ts`) je na Přehledu i na Výsledcích
losování — ty má i webová verze. Částky nejsou nový údaj ze serveru: výherní listina za každým
tahem uvádí, o kolik se hraje příště, a balík je už nese (`jackpotKc`, u Sportky
`tahy[0].jackpot1PoradiKc` a `superJackpotKc`). `data/nejblizsiSlosovani.ts` vezme poslední
stažený tah hry, podle `DNY_LOSOVANI` dopočítá další slosování (zrušená přeskočí) a označí ho
`zastarale`, když už podle pražského času proběhlo (`LOSUJE_SE_OD_HODIN`) — pak se místo částky
ukáže jen věta, že bude známa po stažení výsledků. Nic se kvůli tomu nestahuje navíc.

## Mimořádná slosování

Na losování mimo pravidelné dny (Sportka na Štědrý den a Silvestra) se sází zvlášť. Seznam posílá
backend v balíku (`mimoradnaLosovani`), i předem; aplikace ho drží mezi mezerami v tazích jako
`ChybejiciTah` s `mimoradne: true`. **Platí jen pro tiket, jehož `slosovani.prvni` je tento den**
(`kalendarSlosovani` v `rozsah.ts`), ostatní papírové i virtuální tikety ho přeskočí. Na rozdíl od díry
zůstává v seznamu i vedle svého tahu a pokrytí dat neprodlužuje — kdo prochází `chybejici`, musí
s tím počítat. Tah mimo rozvrh, který v seznamu není, se započítá všem tiketům na všechny dny.
Hlídá to `test/mimoradneSlosovani.test.ts` na skutečných tazích z Vánoc 2026.

## Skupinové sázení

Jeden člověk sází za víc lidí: `Tiket.clenu` (celé ≥ 2, chybí = sám) dělí vklad i výhru. Výchozí počet
členů drží `Stav.skupiny` (nastavení `skupiny`, klíč `klicNazvu`) a předvyplní se ve formuláři podle
názvu; do tiketu se **kopíruje**, pozdější změna skupiny stará čísla nemění. Podíl na člena počítá
`souhrnBilance` po tiketech (`vsazenoNaClenaKc`, `vyhranoNaClenaKc`), protože počet členů se mezi
tikety může lišit. Žádná nová tabulka ani migrace; vše lokálně v šifrovaném úložišti.

Počet členů nikdy neodvozuj potichu: `Stav.ulozTiket` ho **nedědí**, vynechaný znamená „sázím sám“
(zdědí se jen s `zdeditClenu`, což dělá „Přesto uložit“ u dočasného tiketu). Opakovaný sken téhož
sériového čísla a názvu předvyplní počet toho tiketu, ne výchozí počet skupiny. Výchozí počet skupiny
se mění jen vědomou změnou pole, nikdy uložením názvu. Záhlaví skupin čtou počet ze zobrazených
tiketů (`spolecnyPocetClenu`), ne z výchozí hodnoty.

## Duplicity

Duplicita = stejné sloupce (pořadí ani kód doplňkové hry nerozhodují) aspoň na jedno společné
slosování, i budoucí a i u virtuálních tiketů (`duplicity` v `rozsah.ts`). **`Stav.ulozTiket`
ji neuloží** a vyhodí `DuplicitniTiket`; formulář pak nabídne „Nahradit uložený tiket“
(`{ nahradit: ids }`). Vzniká hlavně tak, že jeden ze dvou skenů téhož papíru nepřečte čárový
kód a tikety dostanou různá id (4. 10. 2026 Sportka uživatele). Duplicitu, kterou tiket měl už
před úpravou, uložení netrestá — přejmenování a archivace starých dvojic musí projít; seznam,
detail a přehled je ukazují přes `Stav.prekryvy`. Testy, které potřebují starou dvojici, ji
zapisují rovnou do `ULOZISTE`.

## Kontrola bez uložení

Formulář nabízí nad tlačítkem „Pouze kontrola bez uložení“ (výchozí je uložení). Tiket pak
drží jen `DocasnyTiket` v paměti — modul schválně nezná úložiště ani `Stav`, hlídá to
`test/docasnyTiket.test.ts`. Výsledek ukazuje `Detail` na trase `/kontrola` (`data: { docasny: true }`)
a v `DestroyRef.onDestroy` tiket zapomene; formulář tam naviguje s `replaceUrl`, aby „zpět“
nevedlo zpátky do formuláře. Bez jediného vylosovaného slosování se kontrola neprovede — tiket
by se zapomněl dřív, než by bylo s čím porovnat.

Výsledek nabízí „Vyfotit další tiket“ (a z obrázku / ručně) pro kontrolu několika tiketů po sobě.
Režim série nese query parametr `?kontrola=1` přes focení až do formuláře, kde předvybere
kontrolu bez uložení — schválně ne stav v paměti, aby nezůstal viset, když uživatel sérii
opustí jinudy. Všechny kroky jdou s `replaceUrl`, takže „zpět“ vede vždy na Přidat tiket.

Stejnou nabídku má i detail právě uloženého tiketu: formulář (a „Přesto uložit“) tam naviguje
s `?pridany=1`, odkazy pak vedou bez `kontrola=1`, takže formulář předvybere uložení. Tiket
otevřený ze seznamu parametr nemá a nabídku neukáže.

## Webová verze

`npx ng build --configuration web` → `dist/web/browser` (schválně mimo `webDir` Capacitoru).
Konfigurace nahradí `src/app/data/rezim.ts` souborem `rezim.web.ts` (`WEB = true`) a nic jiného;
adresa backendu zůstává ostrá. Ve webovém režimu:

- trasy jen `tiket/novy`, `kontrola`, `import`, `o-aplikaci` (`webovaTrasa` v `app.routes.ts`),
  přes `#/…` (`withHashLocation`), aby server nemusel přepisovat cesty; kód všech čtyř se
  **přednačte hned po startu** (`PreloadAllModules`) — jinak by si prohlížeč obrazovku výsledku
  stáhl až po odeslání tiketu, server by v logu poznal kontrolu a bez sítě by výsledek nevyšel,
- při `pagehide` se dočasný tiket zapomene a obsah skryje, návrat z back/forward cache stránku
  načte znovu (`odchodZWebu.ts`); `DestroyRef.onDestroy` při odchodu na jiný web nemusí proběhnout,
- formulář tiketu má `autocomplete="off"`, aby prohlížeč čísla neobnovoval ani nepamatoval,
- formulář je vždy „kontrola bez uložení“ a volbu uložení nenabízí, detail nenabízí „Přesto uložit“,
- síť jde přes `sitWeb` (`fetch` bez cookies, Refereru a mezipaměti) ve `stahovani.ts`,
- úložiště jen `UlozisteVPameti`; **žádné localStorage, IndexedDB, cookies ani service worker**,
- sestavení nevkládá kritické CSS (`inlineCritical: false`), protože beasties k němu přidá inline
  `<script>` a ten by CSP z `backend/public/.htaccess` zablokovala.

Hlídá to `test/web.test.ts`; sestavený `index.html` kontroluje jen s `VYZADUJ_WEB=1` (CI) nebo
když `dist/web` existuje. Lokálně `npx ng serve --configuration web` (ostrý backend má CORS `*`).
Ověřeno 11. 12. 2026 v Chrome se CSP jako na serveru: skutečný tiket uživatele (Eurojackpot 4×
s Extra 6) vyšel 640 Kč a výhra 60 Kč, ven šly jen GET na `/v1/`. Tamtéž: obrazovka výsledku se
stáhne při startu a návrat z jiného webu tlačítkem Zpět ukáže jen „Tiket … už byl zapomenut“.

## Ceník

Ceník sázek (`CenikHry`) přichází z backendu v balíku jako `ceny` a ukládá se vždy celý. Cena
papírového tiketu = (sloupce × cena sloupce + doplňková hra) × počet slosování, podle ceníku
v den prvního slosování. Formulář ji předvyplní, ale **neukládá ji** (`cenaKc: null`) — zapečená
by přestala sedět po změně počtu slosování. U zadané nebo přečtené ceny, která nesedí, formulář
i detail ukážou rozpis a `pocetSlosovaniPodleCeny` — nejčastější příčinou je špatně přečtený počet
slosování (720 Kč za Sportku 3 sloupce + Šance je 6 slosování, ne 1). Vytištěná nebo zadaná
cena má vždy přednost — ceník ji nikdy nepřepíše. Před nejstarším záznamem hry (2012, u Eurojackpotu start v ČR 2014) je cena neznámá, nic se neodhaduje.

Koláče v přehledu jsou vlastní SVG bez knihovny. Barvy `--barva-vsazeno` a `--barva-vyhrano`
jsou ověřené na rozlišitelnost pro barvoslepé; hnědá a zelená aplikace to nesplňují.

## Věci, na které se nesmí zapomenout

1. **Sken kódu je ověřený na reálném tiketu** (9. 9. 2026). Čtečka vrací `rawValue` jako
   `undefined`, ale `bytes` dodá — a ty na offsety ze zadání sedí přesně. Bajty jsou
   znaménkové, takže se musí maskovat `& 0xff`.
2. **Snímek pro OCR se ukládá do privátní cache** — vědomá odchylka od zadání, odsouhlasená
   9. 9. 2026. Podmínkou je, že vždycky zmizí a nikdy neskončí v galerii. **Nesahej na
   `snimekTiketu.ts` tak, abys porušil `finally`**; ta záruka je celý důvod, proč je ten
   postup oddělený od napojení na pluginy. Viz `docs/ocr-a-carovy-kod.md`.
3. **Nesahej na `android/app/src/main/AndroidManifest.xml` bez rozmyslu.** Právě dvě oprávnění
   (`CAMERA`, `INTERNET`), `network_security_config` (TLS jen na server výsledků), odstraněný
   Googlí `datatransport`, `allowBackup="false"` a FLAG_SECURE v `MainActivity` jsou akceptační
   kritéria. Hlídá je `test/soukromi.test.ts`, který navíc kontroluje sestavené APK přes
   `aapt2`, když existuje. **Doména backendu je na dvou místech** — `src/app/data/adresa-backendu.ts`
   a `network_security_config.xml` — a test hlídá, že sedí.
4. **Na síť sahá jediný modul**, `src/app/data/stahovani.ts`, a ten nesmí importovat nic, co zná
   tikety. Hlídá to `test/sit.test.ts` — když přidáš `fetch`, `HttpClient` nebo `CapacitorHttp`
   jinam, test spadne. To je záměr, ne překážka.

## Co je zjištěné — neověřuj znovu

Čárový kód tiketu je **PDF417** (ne QR). Struktura payloadu je popsaná v zadání. Podstatné:

- **Vsazená čísla v kódu čitelná nejsou** — jsou v šifrovaném bloku. Ověřeno.
- **Šifrovaný blok má proměnnou délku** (24–72 bajtů), sériové číslo se hledá za značkou
  `02 01 00 16 01 00`, ne na offsetu 89. Na tom offsetu čtení 14. 9. 2026 padalo u tiketů
  bez klubové karty.
- Kód slouží jako zdroj lokálního ID tiketu (sériové číslo → deduplikace) a **hry** (první bajt
  hlavičky: `0x13` EJ, `0x0f` Sportka, `0x0c` EM; Sportka a EM zatím po jednom vzorku).
- Šifrovaný blok se **neláme**, oficiální aplikace se **nereverzuje**, za přihlášení se nechodí.
- Číslo klubové karty je v payloadu v plaintextu — **zahazuje se**, neukládá ani nezobrazuje.

Pluginy: `@capacitor-mlkit/barcode-scanning` a `@capacitor-mlkit/text-recognition`.

`@capacitor/app` je tu jen kvůli systémovému „zpět“ (`app.ts`): bez posluchače `backButton`
Android zavře aplikaci z kterékoliv obrazovky. Žádné oprávnění nepřidává.

## Sestavení pro Play

Release build se podepisuje vlastním klíčem, když jsou v `~/.gradle/gradle.properties`
property `KONTROLA_TIKETU_*`; jinak spadne na ladicí klíč, aby šel R8 ověřit i bez klíče.
Artefakt pro Play dělá `./gradlew :app:publishableBundle`, který bez klíče **selže**.

**AAB a rozdělená APK se musí stavět dvěma spuštěními Gradlu**, ne jedním. Rozdělení podle ABI
se se `shrinkResources` a `bundleRelease` nesnese (AGP 8.13), takže se pro bundle vypíná —
`splits.abi.enable` se odvozuje z názvů požadovaných tasků. Při souběhu se build zastaví
už v konfiguraci. Viz `docs/vydani.md`, „Past: AAB a rozdělená APK se nesnesou“.
