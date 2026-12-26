# Vydání: verzování, podpis a cesta do Google Play

Stav k **14. 9. 2026**. Runbook i zápis rozhodnutí — když se tu něco tváří jako zbytečná
opatrnost, je to nejspíš zapsaná past, na kterou už někdo šlápl.

Předloha postupu je `~/pracovni/kvalita-cena` (`docs/vydani.md` tamtéž). Odchylky jsou
vyznačené.

---

## Verzování

**Zdroj pravdy je kořenový [`VERSION`](../../VERSION) a [`CHANGELOG.md`](../../CHANGELOG.md).**
Všechno ostatní se z nich generuje příkazem (z kořene repozitáře):

```bash
node nastroje/verze/sync.mjs
```

Skript přepíše šest commitovaných souborů:

| Soubor | Co |
|---|---|
| `mobil/package.json` | `"version"` |
| `mobil/package-lock.json` | `"version"` v kořeni a v `packages[""]` |
| `mobil/android/app/build.gradle` | `versionCode` + `versionName` |
| `mobil/src/app/data/verze.generated.ts` | verze a historie pro obrazovku „O aplikaci“ |
| `backend/src/Verze.php` | verze PHP backendu, kterou nese jeho User-Agent |
| `README.md` | řádek „**Verze X.Y.Z** (datum)“ |

Ručně se needitují. Že sedí se zdrojem, hlídá `nastroje/verze/test/verze.test.mjs`
(`node --test 'nastroje/**/*.test.mjs'`) a v CI navíc `sync.mjs` + `git diff --exit-code`
(`.github/workflows/ci.yml`).

### versionCode

```
versionCode = major*10000 + minor*100 + patch
```

`0.1.0` → `100`, `1.0.0` → `10000`, `1.2.3` → `10203`. Roste monotónně s verzí, což je
podmínka Play: **jednou nahraný versionCode se už nikdy nesmí zopakovat ani snížit.** Skript
padá, když `minor` nebo `patch` přeteče přes 99 — `0.100.0` i `1.0.0` by daly `10000`
a Play by aktualizaci odmítl.

### Historie v aplikaci

Do `verze.generated.ts` jdou jen položky changelogu označené `(aplikace)` (a položky bez
suffixu). Změny backendu, jádra a sestavování zůstávají v `CHANGELOG.md` — uživatele mobilu
nezajímá, co se změnilo na serveru nebo ve výpočtu pod kapotou. *(Odchylka od předlohy, která posílá do appky všechno.)*

Generuje se **TypeScript modul**, ne JSON v assetech jako v předloze. Aplikace pak za běhu
nemusí nic číst ani stahovat, což u appky bez síťového oprávnění dává větší smysl.

---

## Podpisový klíč

Klíč je **trvalý artefakt**. Bez Play App Signing znamená jeho ztráta konec aktualizací —
aplikace se stejným `applicationId` už nikdy nepůjde vydat. Zálohuj ho mimo tenhle počítač.

```bash
mkdir -p ~/.keystores
keytool -genkeypair -v \
  -keystore ~/.keystores/kontrola-tiketu-release.jks \
  -alias kontrola-tiketu -keyalg RSA -keysize 4096 -validity 12000
```

Hesla a cesta patří do `~/.gradle/gradle.properties`, **nikdy do repozitáře**:

```properties
KONTROLA_TIKETU_STORE_FILE=/home/petr/.keystores/kontrola-tiketu-release.jks
KONTROLA_TIKETU_STORE_PASSWORD=…
KONTROLA_TIKETU_KEY_ALIAS=kontrola-tiketu
KONTROLA_TIKETU_KEY_PASSWORD=…
```

Otisk klíče (`keytool -list -v -keystore …`) si zapiš sem, ať jde kdykoli ověřit, že Play
podepisuje tím, čím má:

```
Alias:    kontrola-tiketu
Klíč:     4096-bit RSA, SHA384withRSA
SHA-256:  6B:36:88:46:F9:59:30:29:6D:F9:C0:A5:F3:9F:6B:7C:F4:0D:74:A9:1F:46:1A:B4:66:4E:A2:C7:4C:F3:C0:9D
Vytvořen: 10. 9. 2026, platí do 19. 7. 2059
```

`.gitignore` má `*.jks`, `*.keystore` i `keystore.properties` v kořeni repozitáře
i v `mobil/android/` — dvojí pojistka, kdyby se jeden z nich někdy upravoval.

### Měkký podpis, tvrdá publikace

`android/app/build.gradle` založí `signingConfigs.release` **jen když jsou všechny čtyři
property k dispozici**; jinak release build spadne zpátky na ladicí klíč. Ověřit, že R8 nic
nerozbil, musí jít i na stroji, kde klíč není.

Tvrdé jsou až tyhle tasky — bez klíče selžou, a to **před** zdlouhavým R8 buildem:

```bash
cd mobil/android
./gradlew :app:publishableBundle    # AAB pro Play, ověřený jarsignerem
./gradlew :app:publishableApk       # APK pro sideload, ověřené apksignerem
```

Zvlášť, ne najednou — viz „Past: AAB a rozdělená APK se nesnesou“.

`jarsigner` se pouští bez `-strict` — klíč je self-signed a přísný režim by hlásil
`chainNotValidated`, i když je podpis v pořádku.

---

## Google Play

### applicationId

**`cz.petrf22.kontrolatiketu`.** Po prvním nahrání je nezměnitelné; jiné ID znamená novou
aplikaci a ztrátu všech instalací. Je zapsané v `capacitor.config.ts`, `build.gradle`
(`namespace` i `applicationId`), `strings.xml` (`package_name`, `custom_url_scheme`)
a v cestě `android/app/src/main/java/cz/petrf22/kontrolatiketu/`.

### Nahrávaný formát

Do Play jde **AAB** (`mobil/android/app/build/outputs/bundle/release/app-release.aab`).
Rozdělená APK zůstávají pro sideload mimo Play, kde na velkých APK vypršel Play Protect
(viz `mobil/CLAUDE.md`).

### Past: AAB a rozdělená APK se nesnesou

Se zapnutým `shrinkResources` vyrobí R8 zkrácené zdroje **zvlášť pro každou architekturu**
a sestavení bundlu pak spadne na:

```
Multiple shrunk-resources files found in directory '…/shrunk_resources_proto_format/release/minifyReleaseWithR8'
Please disable building multiple APKs when building an Android app bundle.
```

(AGP 8.13, [issuetracker 402800800](https://issuetracker.google.com/402800800).) Narazilo se
na to při prvním ostrém sestavení AAB 10. 9. 2026.

Řešení v `android/app/build.gradle`: `splits.abi.enable` se odvozuje od názvů požadovaných
tasků a pro bundle se rozdělení vypne. AAB si splity dělá sám, takže se tím nic neztrácí.

**Důsledek: AAB a APK se musí stavět dvěma oddělenými spuštěními Gradlu.** Když se zadají
najednou, build se zastaví hned v konfiguraci se srozumitelnou hláškou — bez té kontroly by
z toho tiše vyšlo jen univerzální APK (75 MB místo 26).

### Play App Signing

Doporučené zapnout: nahrávaný klíč zůstane u tebe, distribuční drží Google a ztráta
nahrávacího klíče se dá řešit. Bez něj je ztráta klíče neopravitelná.

### Herní politika — hlavní riziko celého vydání

Google Play má zvláštní pravidla pro **sázení, loterie a hazard**. Tahle aplikace pod ně
podle všeho nespadá, ale posuzovatel to musí poznat na první pohled, jinak hrozí zamítnutí:

- **neumožňuje sázet ani nic kupovat** — tiket si člověk koupil na pobočce, aplikace na něj
  jen kouká,
- **nepřijímá ani nevyplácí peníze**, nemá platby ani in-app nákupy,
- **nepropojuje se s provozovatelem** — na síť chodí jen na vlastní server projektu pro
  veřejné výsledky a systém jí spojení jinam nepustí (`network_security_config`),
- **nesimuluje hazard**, nemá žádnou hru ani náhodu.

Do dlouhého popisu i do formulářů to musí být napsané výslovně. V popisu se vyhni formulacím,
které by šly číst jako slib výhry nebo jako nabídka sázení.

Content rating (IARC) se ptá mimo jiné na odkazy na hazard. Odpovědi si po prvním průchodu
zapiš sem, ať se příště nevymýšlejí znovu:

```
Kategorie: (doplnit)
Odkazy na hazard: (doplnit — aplikace hazard neumožňuje, ale odkazuje na reálnou loterii)
Výsledné hodnocení: (doplnit)
```

### Zásady ochrany osobních údajů

Play vyžaduje **veřejnou URL** se zásadami ochrany osobních údajů u každé aplikace, která
žádá o citlivé oprávnění — `CAMERA` mezi ně patří. Text je
v [`docs/zasady-ochrany-osobnich-udaju.md`](zasady-ochrany-osobnich-udaju.md).

Adresa do Play Console:

```
https://github.com/petrf22/kontrola-tiketu/blob/main/mobil/docs/zasady-ochrany-osobnich-udaju.md
```

Repozitář je veřejný a GitHub markdown vykresluje, takže je to použitelná stránka bez
zakládání webu. Odkaz míří na `main` schválně — zásady mají popisovat, co aplikace dělá teď,
ne co dělala v době vydání. **Když se repozitář kdykoli přepne na soukromý, přestane odkaz
fungovat a Play na to sáhne při první další aktualizaci.**

**Adresa je pevná — soubor se nepřesouvá ani nepřejmenovává.** 13. 9. 2026 se přestěhoval
z `docs/` do `mobil/docs/`, v Play Console zůstala stará adresa s 404 a Play 14. 9. 2026
aktualizaci zamítl („Neplatné zásady ochrany soukromí“). Když přesun jinak nejde: nejdřív
změnit adresu v Play Console (*Obsah aplikace → Zásady ochrany soukromí*), až potom soubor
přesunout. Viz „Past: zamítnutí se tváří jako ‚Položka nenalezena‘“.

### Data safety

Aplikace od stahování výsledků z backendu (`backend/docs/backend.md`) na síť chodí, ale **žádná data
uživatele neodesílá**: jen `GET` na veřejné soubory, pro všechny stejný, bez parametrů,
identifikátorů a cookies. Vsazená čísla, sériová čísla ani výsledky vyhodnocení telefon
neopouštějí.

| Otázka | Odpověď |
|---|---|
| Shromažďuje aplikace data? | Ne |
| Sdílí aplikace data se třetími stranami? | Ne |
| Šifrování při přenosu | Ano — výhradně HTTPS a jen na server výsledků |
| Mazání dat na žádost | Data jsou jen na zařízení, smaže je odinstalace |

**Před prvním nahráním s internetem ověřit v Play Console** aktuální výklad: server hostingu
může do access logu zapsat IP adresu a čas stažení. Aplikace ji nijak nevyužívá a s tiketem
se spojit nedá; kdyby ji Play přesto počítal jako shromažďovaný údaj, jednodušší než ji
deklarovat je access log na hostingu vypnout (`backend/docs/backend.md`, Nasazení, krok 7).

Fotoaparát se používá **výhradně na zařízení**: snímek pro rozpoznání textu žije v privátní
cache aplikace a maže se i při chybě (viz [`ocr-a-carovy-kod.md`](ocr-a-carovy-kod.md)).
Do galerie se nedostane a nikam se neodesílá. Číslo klubové karty, které je v čárovém kódu
tiketu čitelné, se zahazuje.

### Past: ML Kit vtahuje Googlí datatransport

Kdo se podívá do sloučeného manifestu, najde komponenty, které tam nikdo nepsal — zjištěno
při vydání 0.1.1:

```
service  com.google.android.datatransport.runtime.backends.TransportBackendDiscovery   (backend CCT)
service  com.google.android.datatransport.runtime.scheduling.jobscheduling.JobInfoSchedulerService
receiver com.google.android.datatransport.runtime.scheduling.jobscheduling.AlarmManagerSchedulerBroadcastReceiver
```

Vtahuje je **ML Kit** jako tranzitivní závislost; `datatransport` je Googlí přenosová vrstva
pro odesílání záznamů (Firelog). Zní to jako telemetrie, kterou zadání zakazuje.

Do verze 0.1.1 ji neutralizovala absence `INTERNET`. Od stahování výsledků aplikace
`INTERNET` má, takže záruku drží dvě jiné věci:

1. **Všechny tři komponenty jsou ze sloučeného manifestu odstraněné** (`tools:node="remove"`
   v `AndroidManifest.xml`). Bez registrace backendu CCT nemá vrstva kam posílat.
2. **`network_security_config`** pustí TLS jedině na doménu serveru výsledků; spojení na
   `firebaselogging-pa.googleapis.com` ani nikam jinam neprojde ověřením certifikátu.

Ověřit to jde na sestaveném balíčku — oprávnění musí být jen `CAMERA`, `INTERNET` a vlastní
`DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, a v manifestu nesmí být nic z `datatransport`:

```bash
aapt2 dump permissions app-arm64-v8a-release.apk
aapt2 dump xmltree --file AndroidManifest.xml app-arm64-v8a-release.apk | grep -c datatransport   # 0
```

Obojí hlídá `test/soukromi.test.ts`, včetně toho, že doména v allowlistu je přesně ta,
na kterou aplikace posílá dotazy.

Sken kódu i rozpoznání textu bez těchhle komponent fungují (0.2.0 z Play, 14. 9. 2026). Že
spojení jinam selže, hlídá instrumentační test `SitovyAllowlistTest`
(`android/app/src/androidTest/…`). Běží v procesu aplikace, takže na něj platí její
`network_security_config`:

```bash
export ANDROID_HOME=$HOME/Android/Sdk JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
npx ng build && npx cap sync android
cd android && ./gradlew :app:connectedDebugAndroidTest   # telefon přes adb nebo emulátor
```

Ověřuje, že server výsledků vrátí 200, že `firebaselogging-pa.googleapis.com`, `www.google.com`,
`www.allwyn.cz` i nadřazená `petrf22.cz` selžou na nedůvěryhodném certifikátu a že nešifrované
spojení neprojde ani na server výsledků. Chyba sítě není chyba certifikátu, takže offline
zařízení test shodí, místo aby prošel. Potřebuje internet, proto neběží v CI.

### Texty pro store listing

Verzované tady, ne jen v Play Console.

**Krátký popis** (max 80 znaků):

```
Zkontrolujte tiket Eurojackpotu, Sportky i Euromilionů. Nic se neodesílá.
```

**Dlouhý popis** (max 4000 znaků):

```
Zkontrolujte si papírový tiket Eurojackpotu, Sportky nebo Euromilionů přímo v telefonu — bez toho, aby se
kdokoli dozvěděl, že sázíte nebo že jste vyhráli.

Vsazená čísla ani sériová čísla tiketů telefon neopouštějí. Na internet aplikace chodí jen
pro veřejné výsledky losování — stáhne je celé, pro každého stejně, a vyhodnotí až u vás.
Spojit se umí jedině se serverem výsledků; k jiné adrese jí systém spojení nepustí.

CO APLIKACE UMÍ
• Vyfoťte tiket a aplikace z něj přečte vsazená čísla, doplňkovou hru i sériové číslo
• Nebo zadejte čísla ručně, když se fotka nepovede
• Vyhodnotí Eurojackpot, Sportku i Euromiliony včetně Šance, Extra 6, Eurošance a Bonusu
• Ukáže bilanci: kolik tiket stál a kolik zatím vynesl
• Drží tikety v šifrované databázi, klíč je v Android Keystore

JAK SE DOSTANOU DOVNITŘ VÝSLEDKY
Po otevření si aplikace stáhne výsledky losování ze serveru projektu, který je hlídá na
veřejné výherní listině. Stahuje vždy všechno, ne jen to, co se týká vašich tiketů — nikdo
se tak nedozví, který tiket zrovna kontrolujete. Výsledky jde nahrát i souborem.

SOUKROMÍ
• Žádná analytika, žádný crash reporting, žádná telemetrie
• Nic se nedostane do cloudové zálohy
• Obrazovky jsou chráněné proti náhledům v přepínači aplikací
• Snímek pořízený kvůli rozpoznání čísel se hned maže a do galerie se nedostane
• Žádá jen o fotoaparát a o internet kvůli výsledkům losování

CO APLIKACE NENÍ
Není to sázková aplikace. Nedá se v ní sázet, kupovat tikety ani platit. Nepropojuje se
s provozovatelem loterie a nemá k tomu ani technickou možnost. Pracuje jen s papírovým
tiketem, který už máte, a s veřejně publikovanými výsledky losování.

UPOZORNĚNÍ
Vyhodnocení je neoficiální a nezávazné. Aplikace nenahrazuje kontrolu tiketu — závazná je
vždy kontrola na terminálu provozovatele. Výhru lze uplatnit pouze tam, s platným papírovým
tiketem a ve stanovené lhůtě.

Aplikace není oficiální aplikací provozovatele loterie a není s ním nijak spojená.
Eurojackpot, Sportka a Euromiliony jsou ochranné známky svých vlastníků.
```

### Screenshoty

Verzované v `nastroje/screenshoty/`, pět PNG 1080×1920. Generuje je
`nastroje/screenshoty/generuj.mjs` proti aplikaci běžící v prohlížeči:

```bash
cd backend && php -S localhost:8080 -t public tools/vyvojovy-server.php   # výsledky
cd mobil && npx ng serve                                                  # aplikace
node nastroje/screenshoty/generuj.mjs                                     # snímky
```

Backend potřebuje naplněný archiv a publikaci (`php bin/vyherka obnov`, viz
`backend/docs/backend.md`). Bez něj snímek obrazovky „Výsledky“ ukáže nepovedené stažení.

**Proč z prohlížeče, a ne z telefonu:** `MainActivity` nastavuje `FLAG_SECURE`, takže
systémový snímek je černý. Je to akceptační kritérium soukromí a kvůli obrázkům se
obcházet nebude. V prohlížeči běží tentýž kód i HTML jako ve webview; liší se jen úložiště
(paměť místo SQLCipher) a varování „Běžíš v prohlížeči“, které skript skrývá — na telefonu
se nezobrazuje nikdy.

Obrazovky s kamerou takhle nafotit nejdou, potřebují nativní ML Kit. Play je nevyžaduje.

Čím se řídí rozměr: Play chce delší stranu nejvýš dvojnásobek kratší a pro propagaci aspoň
1080 px. Proto 432×768 CSS při hustotě 2,5. Průhlednost Play odmítá, takže `bez-alfy.py`
po každém generování převede snímky na 24bitové PNG a zkontroluje rozměr.

Ukázkové tikety jsou vymyšlené, ale vyhodnocují se proti skutečným tahům z lokálního backendu
— všechny částky tedy spočítá jádro z reálné tabulky výher a žádná není opsaná natvrdo.
Skutečné tikety uživatele se k tomu nepoužívají.

### Cesta do produkce

Podmínka pro nové osobní účty — **uzavřený test s 12 testery přihlášenými souvisle 14 dní** —
tenhle účet neblokuje. Stav k 14. 10. 2026 v Play Console: produkce „Neaktivní“, otevřený
test „Aktivní · 1 země“, interní test aktivní, uzavřený neaktivní. Panel aplikace rovnou nabízí
úkoly produkčního vydání (země a oblasti → náhled a potvrzení → odeslat ke kontrole →
publikovat) a žádost o přístup k produkci nikde nežádá. Jestli se po otevření úkolů neobjeví
další podmínka, ověřené není.

Kolik lidí aplikaci má, ukazuje domovská stránka Play Console: *Publikum s nainstalovanou
aplikací* (14. 10. 2026: 17) a *Akvizice uživatelů* za 30 dní (27). Jen souhrnná čísla bez
jmen, včetně vlastních zařízení. Otevřený test si najde kdokoliv v obchodě, nejen pozvaní.
Aplikace sama nic nehlásí — žádná telemetrie je akceptační kritérium.

Odkaz, přes který se tester přihlásí, se kopíruje z *Testeři → Připojit se na webu* dané
stopy, nesestavuje se ručně: uzavřený a otevřený test mají
`https://play.google.com/apps/testing/cz.petrf22.kontrolatiketu`, interní test vlastní
`https://play.google.com/apps/internaltest/<číslo>`. Tester musí být v **zaškrtnutém**
seznamu té stopy (i vlastník účtu) a Obchod Play musí být přepnutý na tentýž účet.

### Past: zamítnutí se tváří jako „Položka nenalezena“

Narazilo se na to 14. 9. 2026 u verze 0.2.0. Příznaky:

- přišel e-mail „Your update … is live in the store“,
- odkaz do obchodu hlásí „Položka nenalezena“, odkaz pro testery „App not available … isn't
  available for this account“ — na telefonu i na PC, takže to není telefonem ani účtem,
- stopa v Play Console píše „Tento kanál je pozastaven. Testeři toto vydání nedostávají.“

Pozastavený kanál je jen důsledek. Příčina je v **Soulad se zásadami** (*Policy status*):
„Aktualizace zamítnuta — Neplatné zásady ochrany soukromí“, protože adresa zásad vracela 404
(viz „Zásady ochrany osobních údajů“). Oprava: odstranit důvod zamítnutí, odeslat změny ke
kontrole v *Přehledu publikování*, po schválení obnovit kanál a zkontrolovat *Země/oblasti*.

**Když aplikace v Play „zmizí“, první pohled patří do *Souladu se zásadami*,** ne do nastavení
testerů.

### Doporučení Play Console

Po vydání 1.0.0 (14. 10. 2026) ukázala Play Console čtyři doporučení. Nejsou to zamítnutí,
jen varování. Co se s nimi udělalo a proč, ať se to při dalším vydání neřeší znovu:

| Doporučení | Odkud | Co s ním |
|---|---|---|
| Zobrazení bez okrajů nemusí fungovat (SDK 35) | obecné upozornění pro `targetSdk` ≥ 35 | nic — Capacitor to řeší sám |
| Zastaralé `setStatusBarColor`, `setNavigationBarColor`… | knihovny, ne náš kód | nic — nejde opravit u nás |
| `screenOrientation="portrait"` u `GmsBarcodeScanningDelegateActivity` | `play-services-code-scanner` | aktivita odstraněná z manifestu |
| R8: míra optimalizace 44 %, zmenšování zdrojů, AGP 9 | naše široká `-keep` pravidla | zapnuté optimalizované zmenšování zdrojů, zbytek odložený |
| Upozornění: bundle obsahuje nativní kód bez ladicích symbolů (1.0.1) | SQLCipher a ML Kit | nic — symboly záměrně nenahráváme |

- **Bez okrajů.** Capacitor 8 (`SystemBars` v `@capacitor/android`) na Androidu 15+ odsadí
  WebView o systémové lišty — `index.html` nemá `viewport-fit=cover`, takže obsah pod lišty
  nezalézá. `enableEdgeToEdge()` do `MainActivity` nepatří, okraje spravuje Capacitor.
- **Zastaralá API** volají jen knihovny: `datepicker` z Material (aplikace ho nikdy neotevře),
  `IONCAMRImageEditorActivity` z pluginu kamery (editor jen při `allowEdit: true`, nepoužíváme)
  a obfuskované `n4.e.onCreate` — mapování se mezi buildy mění, ale podle tvaru je to dialog
  z Material, nejspíš `BottomSheetDialog` z výběru zdroje kamery (`CameraSource.Prompt`, taky
  nepoužíváme). Zmizí s aktualizací knihoven.
- **Orientace.** `GmsBarcodeScanningDelegateActivity` patří k `BarcodeScanner.scan()` přes
  modul stahovaný z Google Play, který aplikace záměrně nepoužívá. Manifest ji odstraňuje
  (`tools:node="remove"`) a `test/soukromi.test.ts` to hlídá.
- **R8.** `android.r8.optimizedResourceShrinking=true` v `android/gradle.properties`; AAB
  i rozdělená APK s ním prošly. Míru optimalizace drží dole pravidla `-keep class … { *; }`
  pro Capacitor a ML Kit v `proguard-rules.pro`. Zúžit je jde, ale zisk je malý (velikost tvoří
  nativní knihovny) a chyba se projeví až pádem na telefonu — samostatný úkol s ověřením na
  zařízení. **AGP 9** až s Capacitorem, který ho podporuje; teď je postavený na AGP 8.13
  (viz „Přechod na Capacitor 9“).
- **Ladicí symboly.** `ndk { debugSymbolLevel }` v `app/build.gradle` záměrně chybí. Symboly
  samy žádná data nesbírají — pády posílá Android vitals podle nastavení telefonu tak jako tak,
  symboly by jen zčitelnily nativní část výpisu v Play Console. Nativní kód ale není náš
  (SQLCipher, ML Kit) a jeho knihovny přicházejí bez symbolů, takže by se nahrálo jen málo.
  Upozornění u každého nahraného bundlu se ignoruje, vydání neblokuje.

### Přechod na Capacitor 9

Nutný kvůli Play: aktualizace musí cílit na API vydané nejpozději před rokem. `targetSdk` 36
platí od 31. 8. 2026; **API 37 bude podle stejného cyklu povinné zhruba koncem srpna 2027**
(oficiální datum k 15. 10. 2026 ještě není). Capacitor 8 stojí na AGP 8.13 a `compileSdk` 36.

Capacitor 9 je stabilní (9.1.x, prosinec 2026) a přináší najednou:

- AGP 9.4.1, Gradle wrapper 9.8.2 (`cap migrate`), `compileSdk`/`targetSdk` 37,
  `minSdkVersion` 26 (teď 24 — konec Androidu 7),
- vestavěný Kotlin v AGP 9 — pluginy kamery a souborů dnes aplikují `kotlin-android` samy,
- pluginy ve verzi 9 — `@capacitor/*` i `@capacitor-mlkit/*` od capawesome.

**Nedělat po kouskách.** Gradle ≥ 9.6 s AGP 8.13 nesestaví (odstraněné interní API; zavřené
PR #5 Dependabotu s Gradlem 9.8.1) a AGP 9 s Capacitorem 8 jde jen s obezličkami
(`android.builtInKotlin=false`, `android.newDsl=false`, záplaty pluginů). Dependabot proto
major AGP ani Gradle wrapperu nenabízí (`.github/dependabot.yml`). Přechod je jedna větev, až
bude Capacitor 9 stabilní a ML Kit pluginy pro něj vyjdou: `npx cap migrate`, pak
`test/soukromi.test.ts` proti sestavenému APK (`aapt2`, sloučený manifest — oprávnění,
`datatransport`, odstraněné aktivity) a sken a fotka tiketu na telefonu.

**Stav k 11. 12. 2026:** `@capacitor-mlkit/*` jsou nejvýš ve verzi 8.2.2, pro Capacitor 9 zatím
nevyšly. PR #44 Dependabotu (Capacitor 9.1.0) na buildu pro Android padalo a je zavřené; hlavní
verze `@capacitor/*`, `@capacitor-community/*` a `@capacitor-mlkit/*` Dependabot ignoruje
(`.github/dependabot.yml`). Až ML Kit 9 vyjde, ignorování odebrat a přejít podle postupu výše.

Čtečka kódů od 8.2 (capawesome) už v `scan()` nevolá Googlí modul, ale vlastní `ScanActivity`
(`exported="false"`), kterou přidává do manifestu. Aplikace `scan()` nepoužívá (jen `startScan`
a `readBarcodesFromImage`), takže aktivita leží nevyužitá; při přechodu zvážit `tools:node="remove"`
jako u `GmsBarcodeScanningDelegateActivity`.

---

## Postup vydání

`main` je od 19. 11. 2026 na GitHubu chráněná pravidlem „Ochrana main“: změny do ní jdou
**jen přes pull request** (bez povinného schválení, s CI). Přímý push do `main` GitHub odmítne
(`GH013: Repository rule violations`) — narazilo na to vydání 1.3.0, které původní postup
„commit a tag přímo v `main`“ ještě počítal.

Vydání proto vzniká ve vlastní větvi a **tag se dává až po sloučení**, na commit „Vydat X.Y.Z“:

0. Z aktuálního `main` (`git fetch`, `main` = `origin/main`, čistý strom) založit větev
   `git switch -c vydani-X.Y.Z`.
1. Doplnit položky do `## [Nezveřejněno]` v `CHANGELOG.md` a přejmenovat sekci
   na `## [X.Y.Z] – RRRR-MM-DD`.
2. Zapsat `X.Y.Z` do `VERSION`.
3. `node nastroje/verze/sync.mjs` — přepíše šest generovaných souborů.
4. `git diff --stat` — musí ukázat právě těch šest plus `VERSION` a `CHANGELOG.md`.
   Cokoli navíc znamená, že skript sáhl, kam neměl; zastavit se.
5. Testy všech částí:
   ```bash
   (cd mobil && npm test && npm run typecheck)
   (cd backend && composer test && composer phpstan)
   node --test 'nastroje/**/*.test.mjs'
   ```
6. Commit, PR a sloučení **merge commitem**:
   ```bash
   git commit -am 'Vydat X.Y.Z'
   git push -u origin vydani-X.Y.Z
   gh pr create --base main --title 'Vydat X.Y.Z'
   gh pr checks <číslo> --watch
   gh pr merge <číslo> --merge --delete-branch
   ```
   Rebase ani squash ne: GitHub při nich commity přepíše na nové hashe, takže otestovaný commit
   „Vydat X.Y.Z“ by v `main` nebyl a tag by visel mimo její historii.
7. Tag na commit „Vydat X.Y.Z“, který je teď díky merge commitu v `main`:
   ```bash
   git switch main && git fetch --prune && git merge --ff-only origin/main
   git branch -d vydani-X.Y.Z
   git merge-base --is-ancestor <hash> origin/main     # musí projít
   git tag -a vX.Y.Z <hash> -m 'Verze X.Y.Z'
   git push origin vX.Y.Z
   ```
8. Sestavit AAB z tagu (níž) a nahrát do Play Console.
9. Ze stejného tagu nahrát webovou verzi: `nastroje/web/nasad.sh "$WORKDIR"` (součást každého
   vydání od 1.4.3; podrobnosti v `backend/docs/backend.md`, „Webová verze“).
10. Sepsat poznámky k vydání pro Play (níž) a uložit je vedle AAB.

### Poznámky k vydání pro Google Play

Play Console je u vydání chce v poli *Poznámky k vydání*. Vznikají z `CHANGELOG.md`, ne z commitů:

- **Rozsah: všechno od verze, která je naposledy v Play.** Výchozí předpoklad je předchozí tag.
  Když se některá verze do Play nenahrála, poznámky zahrnou i její položky — v shrnutí vydání
  proto vždy napsat, od které verze poznámky počítají, ať to jde opravit.
- **Jen položky `(aplikace)`.** Backend, jádro bez viditelného dopadu a build uživatele nezajímají.
  Když žádná položka `(aplikace)` není, napsat to a nic nevymýšlet.
- **Přepsat pro uživatele, ne zkopírovat.** Vykat jako store listing, krátce, bez interních
  názvů (`ceny`, `verzeFormatu`, SQLCipher…). Nepřislibovat nic, co verze neumí.
- **Nejvýš 500 znaků** mezi tagy (limit Play na jazyk); počítat znaky, ne bajty:
  `python3 -c 'import sys; print(len(sys.stdin.read().strip()))' < poznamky.txt`.
- Formát, jak ho Play Console čeká — odrážky `•`, každá změna na vlastním řádku:
  ```
  <cs-CZ>
  • …
  </cs-CZ>
  ```
- Uložit do `~/releases/kontrola-tiketu/vX.Y.Z/poznamky-k-vydani.txt` a vypsat v shrnutí vydání.

**Výjimka: první vydání do produkce** (1.0.0, 14. 10. 2026). Produkční uživatelé předchozí
verze neviděli, takže seznam oprav proti 0.12.1 by jim nic neřekl. Poznámky tehdy
**představují celou aplikaci**:

- Funkce se berou z dlouhého popisu v obchodě (výše), ne z hlavy — tak poznámky neslibují
  nic, co aplikace neumí. Novinky z `(aplikace)` v CHANGELOG mezi nimi mají vlastní odrážku.
- **Upozornění, že vyhodnocení je neoficiální, má přednost před funkcemi.** Když se do 500
  znaků nevejde všechno, vypadne funkce (u 1.0.0 bilance), ne upozornění. Znění stejné jako
  v hlavičce aplikace: „Vyhodnocení je neoficiální, závazná je kontrola na terminálu Allwyn.“
- Změny serveru se ani tady nevypisují — platí pro všechny verze aplikace najednou.

Poznámky k 1.0.0 (463 znaků včetně značek):

```
<cs-CZ>
• První ostrá verze: zkontrolujte papírový tiket Eurojackpotu, Sportky i Euromilionů bez toho, aby se kdokoli dozvěděl, že sázíte.
• Vyfoťte tiket, nebo zadejte čísla ručně. Vyhodnotí i Extra 6, Šanci a Eurošanci.
• Výsledky losování se stahují celé, pro každého stejně. Vaše čísla telefon neopouštějí.
• U každé hry vidíte, do kdy výsledky máte a které losování ještě chybí.
• Vyhodnocení je neoficiální, závazná je kontrola na terminálu Allwyn.
</cs-CZ>
```

Další vydání po 1.0.0 se vrací k běžnému pravidlu — změny od verze naposledy v Play.

### Z čeho stavět

**Z tagu a v odděleném worktree**, ne z rozpracovaného hlavního checkoutu — jinak se do
vydaného balíčku snadno dostane něco, co v tagu není:

```bash
WORKDIR=$(mktemp -d -t kontrola-tiketu-vX.Y.Z-XXXX)
git worktree add "$WORKDIR" vX.Y.Z

# local.properties se negituje; bez něj build spadne na chybějící sdk.dir
cp mobil/android/local.properties "$WORKDIR/mobil/android/"

cd "$WORKDIR/mobil"
npm ci
export ANDROID_HOME=$HOME/Android/Sdk JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
npx ng build && npx cap sync android
cd android
./gradlew :app:publishableBundle    # AAB pro Play
./gradlew :app:publishableApk       # APK na vyzkoušení na telefonu; zvlášť, ne najednou

mkdir -p ~/releases/kontrola-tiketu/vX.Y.Z
cp app/build/outputs/bundle/release/app-release.aab ~/releases/kontrola-tiketu/vX.Y.Z/
cp app/build/outputs/apk/release/app-arm64-v8a-release.apk ~/releases/kontrola-tiketu/vX.Y.Z/
```

Webová verze ze stejného worktree, z kořene repozitáře: `nastroje/web/nasad.sh "$WORKDIR"`.
Teprve pak uklidit: `git worktree remove "$WORKDIR"`.

### Hotfix už vydané verze

```bash
git checkout -b oprava-X.Y.x vX.Y.Z
# oprava, VERSION → X.Y.(Z+1), node nastroje/verze/sync.mjs, commit
git tag -a vX.Y.(Z+1) -m 'Verze X.Y.(Z+1)'
```

Tag hotfixu leží mimo `main` — to je u opravy starší verze v pořádku. Samotnou opravu (bez
změny verze, pokud `main` už je dál) pak dostat do `main` běžným PR.

---

## Kontrolní seznam před nahráním

- [ ] `npm test` v `mobil/` prochází — hlavně `soukromi.test.ts`, který ověřuje i sestavené APK
      přes `aapt2`, že má právě `CAMERA` a `INTERNET` a žádný `datatransport`, a `sit.test.ts`
- [ ] `node nastroje/verze/sync.mjs` nezmění žádný soubor
- [ ] `versionCode` v `output-metadata.json` je vyšší než naposledy nahraný do Play
- [ ] adresa zásad z Play Console (*Obsah aplikace → Zásady ochrany soukromí*) žije:
      `curl -s -o /dev/null -w '%{http_code}' -L <adresa>` vrací `200`
- [ ] *Soulad se zásadami* v Play Console neukazuje žádné zamítnutí
- [ ] `publishableBundle` doběhl a vypsal „Podpis ověřen“
- [ ] aplikace nainstalovaná z release APK na telefonu funguje: fotka tiketu, sken kódu,
      stažení výsledků po otevření i tlačítkem, import souboru, vyhodnocení
- [ ] v režimu letadlo se aplikace otevře bez chyby a stažení ohlásí, že server není dostupný
- [ ] po změně `network_security_config.xml`, manifestu nebo síťových knihoven projde
      `./gradlew :app:connectedDebugAndroidTest` (síťový allowlist, viz výše)
- [ ] obrazovka „O aplikaci“ ukazuje správné číslo verze
- [ ] poznámky k vydání pokrývají všechny verze od té, která je naposledy v Play
- [ ] doména v `src/app/data/adresa-backendu.ts` (`kontrolatiketu.petrf22.cz`) odpovídá
      nasazenému backendu, backend na ní
      běží a `curl -sI …/v1/manifest.json` vrací `text/plain` (`backend/docs/backend.md`)

## Co vydání ještě blokuje

- ~~Doména backendu~~ — `kontrolatiketu.petrf22.cz` (12. 9. 2026), v aplikaci
  i v `network_security_config.xml`. Backend na ní běží od 13. 9. 2026.
- ~~Spojení jinam než na server výsledků musí selhat~~ — ověřeno 11. 12. 2026 na emulátoru
  (AVD `Medium_Phone`, Android 16, API 36) testem `SitovyAllowlistTest`: server výsledků projde,
  Google, Allwyn i `petrf22.cz` selžou na nedůvěryhodném certifikátu. Test spadne v režimu
  letadlo i po přidání systémových autorit do `base-config`, takže by rozbitý allowlist
  odhalil. **Na fyzickém telefonu zatím neběžel**; Network Security Config je z AOSP, takže
  rozdíl u HyperOS se nečeká, ale ověřený není. Stažení přes allowlist a fotka i kód bez
  `datatransport` fungují na telefonu od 0.2.0 z Play (14. 9. 2026). Kdyby prázdné
  trust-anchors Android někdy odmítl, náhradou je pinning na certifikát domény
  (`<certificates src="@raw/…" />`).

- ~~Podpisový klíč~~ — vytvořen 10. 9. 2026, otisk výše. **Zálohovat mimo tenhle počítač;
  bez něj se aplikace se stejným `applicationId` už nikdy nevydá.**
- ~~Veřejná adresa se zásadami~~ — vyřešená, viz výše.
- ~~Šance u Sportky na reálném tiketu~~ — podoba řádku `Šance:` ověřená na fotce 14. 9. 2026
  (`docs/ocr-a-carovy-kod.md`, „Jak tikety vypadají“), výhra Sportky se Šancí sedí na částku
  vyplacenou prodejnou (`test/tiketyUzivatele.test.ts`, tikety z 2. 10. 2026).
- ~~Tiket Euromilionů na papíře~~ — rozvržení sloupců, popisek Eurošance i čárový kód ověřené
  na fotce 14. 9. 2026, výhra s Eurošancí sedí na vyplacenou částku (tentýž test).
- ~~Backend s formátem 2~~ — nasazený 13. 9. 2026 spolu s vydáním 0.2.0. Aplikace do 0.1.1
  ze serveru už nestáhne nic (balík ve formátu 2 odmítne s výzvou k aktualizaci).
