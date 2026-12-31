# Změny

Formát vychází z [Keep a Changelog](https://keepachangelog.com/cs/), text je česky (konvence
repa, viz `CLAUDE.md`). Postup vydání popisuje [`mobil/docs/vydani.md`](mobil/docs/vydani.md).

Tenhle soubor a kořenový `VERSION` jsou **zdroj pravdy o verzi**. Čísla verzí v `package.json`,
`versionCode`/`versionName` v `mobil/android/app/build.gradle` i historie zobrazená v aplikaci
z nich vznikají přes `node nastroje/verze/sync.mjs` — needituj je ručně.

**Každá položka musí být na jednom řádku** — parser víceřádkové položky neumí a raději spadne,
než by je tiše uřízl. Dlouhý řádek je tu žádoucí kompromis za jednoduchost skriptu.

Suffix v závorce na konci položky říká, čeho se změna týká: `(aplikace)`, `(jádro)`,
`(backend)`, `(build)`; `(fetcher)` zůstává jen ve starých položkách. Do historie v aplikaci se
dostanou jen položky označené `aplikace` — uživatele mobilu nezajímá, co se změnilo na serveru
ani v sestavování. Vydání, ve kterém
pro uživatele nic není, se v aplikaci neukáže vůbec.

## [1.4.4] – 2026-12-31

### Změněno
- Přehled je kratší: místo karet jednotlivých názvů má jeden souhrn, který se řídí volbou „Název tiketu“ — „Vše“ ukáže společný součet, vybraný název jen své částky, podíl na člena, počet tiketů, grafy a odkaz na své tikety (aplikace)
- Volba všech tiketů ve filtru názvu se jmenuje „Vše“, protože zahrnuje i tikety bez názvu (aplikace)
- Blok s jackpoty na Přehledu a Výsledcích losování má nadpis „Příště se hraje o“ (aplikace)
- Sloupce v detailu tiketu vypadají po slosování stejně jako před ním včetně čísla sloupce, přibudou jen shody a pořadí výhry (aplikace)
- Webová verze se při vydání sestaví z tagu a nahraje skriptem, který porovná server se sestavením (build)
- Hlídač při nedostupném serveru vypíše IP adresu, ze které se ptal (build)
- Aktualizace knihoven Capacitor a PHPStan (build)

## [1.4.3] – 2026-12-26

### Opraveno
- Tiket vsazený na mimořádné slosování Sportky (Štědrý den, Silvestr) čeká na svůj den, i když výsledek ještě není — dřív ho aplikace do té doby ukazovala na nejbližší pravidelné slosování; formulář u něj místo výběru dnů napíše, že platí jen na tento den (aplikace)
- Mimořádné slosování se nezapočítá běžnému tiketu na víc slosování ani virtuálnímu tiketu, protože se na ně sází zvlášť; tiketům přes 24. 12. 2026 se výsledek přepočítá (aplikace)
- Fotka tiketu s dnem `(ČT)` v hlavičce už nebrání rozpoznání hry (aplikace)
- Backend se na mimořádná losování (Štědrý den, Silvestr) ptá týž večer: vede je `config/mimoradna-losovani.json`, publikují se v balíku jako `mimoradnaLosovani` a hlídač je vyžaduje jako pravidelná — tah Sportky z 24. 12. 2026 dorazil až s pátečním dotazem (backend)
- Výpadek serveru výsledků hlásí hlídač až po třech neúspěšných pokusech z různých strojů, ne po prvním (build)

### Změněno
- Aktualizace knihoven Angular a Prettier (build)

## [1.4.2] – 2026-12-23

### Opraveno
- Seznam tiketů otevřený přes noc se po návratu do aplikace přeřadí podle nového dne — včerejší tiket už nezůstane nad těmi, které na slosování teprve čekají; podle nového dne se v seznamu i v detailu řídí také text o čekání na slosování (aplikace)
- Virtuální tiket s koncem kontroly v daleké budoucnosti, třeba po překlepu v roce, už nezdržuje řazení seznamu (aplikace)

## [1.4.1] – 2026-12-23

### Změněno
- Tikety se v seznamu řadí podle data slosování místo data uložení: nahoře jsou ty, které na slosování teprve čekají, od nejbližšího, pod nimi odlosované od nejnovějšího — tiket koupený dopředu tak nezapadne; při seskupení podle názvu platí pořadí uvnitř skupin (aplikace)
- Částky na nejbližší slosování jsou na Přehledu a Výsledcích losování barevně zvýrazněné (aplikace)
- Webová verze má v prohlížeči ikonu aplikace (build)
- Aktualizace knihoven Angular, Capacitor a dalších (build)

## [1.4.0] – 2026-12-19

### Přidáno
- Přehled a Výsledky losování ukazují, o kolik se hraje na nejbližším slosování — jackpot Eurojackpotu a Euromilionů, u Sportky jackpot 1. pořadí a Superjackpot; částky jsou z výherní listiny posledního staženého slosování, takže fungují i bez internetu, a ve webové verzi jsou na Výsledcích losování (aplikace)

## [1.3.3] – 2026-12-13

### Přidáno
- Webová verze na kontrolatiketu.petrf22.cz: ruční zadání čísel a kontrola bez uložení přímo v prohlížeči, bez focení a bez ukládání tiketů (build)
- Server vydává z kořene domény webovou verzi s přísnou CSP — skripty a dotazy jen z vlastní domény (backend)

### Změněno
- Čárka, tečka nebo pomlčka mezi čísly sloupce se při psaní rovnou změní na mezeru, takže je vidět, že čísla oddělila (aplikace)

## [1.3.2] – 2026-12-11

### Opraveno
- Tiket s dvoucifernou cenou (třeba 30 nebo 60 Kč za jedno slosování) se z fotky přečte správně — řádek s datem a cenou už nevypadá jako další sloupec s číslem 30 a cena se doplní (aplikace)
- Že aplikace nepustí spojení jinam než na server výsledků, hlídá test na zařízení; tikety bez doplňkové hry jsou ověřené na skutečných fotkách všech tří her (build)

## [1.3.1] – 2026-12-11

### Opraveno
- Čísla sloupce jde oddělit i čárkou, tečkou nebo pomlčkou — číselná klávesnice Samsungu nemá mezeru, takže tikety na ní nešly zadat ani opravit (aplikace)
- Aktualizované knihovny: Angular, Capacitor, PHPStan a Prettier (build)

## [1.3.0] – 2026-11-29

### Opraveno
- Dva ručně zadané tikety se stejnými hlavními a jinými euročísly se už nepřepíšou — každý ruční tiket má vlastní identifikátor (aplikace)
- Tiket se vyhodnotí jen na slosování, na která platí: starý papír nedostane výsledek z jiného roku a období bez výsledků se počítá jako chybějící, ne jako jistá nula (aplikace)
- Vsazená Šance bez výsledku ukáže „čeká na výsledek Šance“ místo konečné nuly a u starých losování bez sedmého pořadí už sousední číslice nevyhrává (aplikace)
- Losování, která se nekonala, aplikace z balíku pozná a nečeká na ně (aplikace)
- Výsledky se před uložením kontrolují celé a ukládají najednou; ručně naimportovaný starší soubor už nezablokuje aktualizaci ze serveru (aplikace)
- Doskenování kódu po fotce i fotka po kódu zachová datum, opravená čísla i režim uložení a nový tiket nepřevezme sériové číslo předchozího (aplikace)
- Kamera po odchodu ze skenu nezůstane běžet a pozdě dokončený sken nezmění nový formulář (aplikace)
- Ladicí sestavení nevypisuje do systémového logu heslo databáze ani obsah tiketů (build)
- Dočasné fotky tiketu se uklidí i po přerušení aplikace (aplikace)
- Když fotka vynechá sloupec, formulář ho ukáže jako chybějící místo tichého přečíslování (aplikace)
- Chyba čtení databáze při startu se ukáže česky a jde zkusit znovu (aplikace)
- Datum tiketu se v cizí časové zóně neposune o den a co už se vylosovalo, se počítá podle pražského času (aplikace)
- Dělená výhra v I. pořadí Extra 6 se ukazuje jako horní odhad vedle potvrzené částky (aplikace)
- Nečitelná nebo neúplná odpověď výherní listiny nepřepíše archivovanou úplnou listinu a poškozený soubor v archivu nezastaví obnovu (backend)
- Balík nese zrušená losování (`zrusenaLosovani`) (backend)
- Hlídač kontroluje formát balíku, seznam tahů i balík aktuálního roku; CI ověřuje sestavené APK (build)
- Aktualizované knihovny: Angular, jsdom, PHPStan a Gradle wrapper (build)

## [1.2.2] – 2026-11-29

### Opraveno
- Chybějící výsledky losování se už neztratí: aplikace si je po aktualizaci znovu načte ze serveru, nezapomene je po importu výsledků jen jedné hry ani při pádu uprostřed ukládání (aplikace)
- Tiket na losování bez výsledků se při hledání duplicit neposune na pozdější losování, takže nebrání uložení jiného tiketu (aplikace)
- Balík s chybějícími tahy má formát verze 3: starší aplikace ho odmítne s výzvou k aktualizaci, místo aby díry tiše přehlédla; balíky bez děr zůstávají ve verzi 2 (backend)
- Chybějící tahy se hledají od data, odkdy platí dnešní rozvrh hry, bez posuvného okna — nalezená díra nezmizí uplynutím času a historický export nehlásí díry podle dnešního rozvrhu (backend)
- Hlídač ověřuje každé splatné losování posledních 10 týdnů i s tabulkou výher, respektuje zrušená losování a přijme jen platná jména balíků bez přesměrování (build)

## [1.2.1] – 2026-11-28

### Přidáno
- Backend v ročním balíku hlásí chybějící tahy (`chybejiciTahy`): losování podle rozvrhu, které v datech chybí, ačkoliv pozdější tah téže hry už je; skutečně zrušená losování se zapisují do `config/bez-losovani.json` (backend)
- Hlídač backendu v GitHub Actions každé tři hodiny kontroluje, že výsledky každého losování dorazily včas i s tabulkou výher a bez děr; při problému přijde e-mail (build)

### Opraveno
- Když výsledky jednoho slosování chybí, ale pozdější už jsou, tiket se na ně nevyhodnotí jako konečný a nepřeskočí na pozdější losování; patička chybějící losování ohlásí (aplikace)

## [1.2.0] – 2026-11-19

### Přidáno
- Skupinové sázení: tiket nese počet členů, kteří se dělí o vklad i výhru; počet se zapamatuje k názvu („Práce“) a při zadání dalšího tiketu téhož názvu se předvyplní (aplikace)
- Detail, seznam a přehled ukazují vklad, výhru a bilanci na jednoho člena, přehled i „Můj podíl“ přes všechny skupinové tikety (aplikace)

### Změněno
- Generátor verze přepisuje i verzi v `mobil/package-lock.json`, takže ji už nesrovnává až Dependabot (build)
- Projektový příkaz pro vydání se jmenuje `/release-kontrola-tiketu` (build)

## [1.1.4] – 2026-10-21

### Opraveno
- Když zavřete fotoaparát nebo výběr obrázku bez fotky, aplikace už neukáže anglickou chybu „User cancelled photos app“ — zůstane jen nabídka vyfotit znovu (aplikace)
- Chyby fotoaparátu, čtečky čárového kódu a databáze se ukazují česky, například když telefon nepovolí přístup ke kameře (aplikace)

## [1.1.3] – 2026-10-21

### Změněno
- Obrysová tlačítka mají výraznější okraj, v tmavém režimu jsou lépe vidět; „Přesto uložit mezi mé tikety“ je přes celou šířku a odliší se od upozornění (aplikace)
- Nabídka „Máš další tiket?“ se ukáže i po uložení nového tiketu, takže jde fotit tikety po sobě i s ukládáním (aplikace)

## [1.1.2] – 2026-10-19

### Změněno
- Po kontrole bez uložení vidíte cenu tiketu, výhru a bilanci hned pod názvem hry; upozornění, že tiket není uložený, je až pod nabídkou dalšího tiketu a je označené jako varování, ne jako chyba (aplikace)
- Tlačítka mají v celé aplikaci jednotný vzhled jako volby na Přidat tiket; plnou barvu má jen hlavní akce obrazovky a „Akce tiketu“ je v detailu vpravo (aplikace)

## [1.1.1] – 2026-10-16

### Opraveno
- Tlačítko „Vyfotit další tiket“ po kontrole bez uložení už je čitelné — text splýval s pozadím (aplikace)

## [1.1.0] – 2026-10-16

### Přidáno
- Po kontrole bez uložení můžete rovnou vyfotit další tiket (nebo ho načíst z obrázku či zadat ručně) a kontrolovat tak několik tiketů po sobě, aniž by se ukládaly; Zpět vede vždy na Přidat tiket (aplikace)

## [1.0.2] – 2026-10-15

### Opraveno
- Volba „Pouze kontrola bez uložení“ už nerozbaluje sekci „Rozsah kontroly“ — ta se otevře sama, jen když tiket kontrolujete za jiné období než na papíře (aplikace)

### Změněno
- Aktualizované knihovny: Angular, Capacitor, testovací nástroje, Gradle wrapper a PHPStan (build)

## [1.0.1] – 2026-10-14

### Změněno
- Sestavení podle doporučení Google Play: z balíku vypadla nepoužívaná pomocná obrazovka čtečky kódů od Googlu, zamčená na výšku, a R8 zmenšuje zdroje optimalizovaně (build)
- Testy všech částí a ladicí sestavení Androidu běží na GitHubu u každé změny, aktualizace knihoven hlídá Dependabot (build)

## [1.0.0] – 2026-10-14

### Opraveno
- Patička i obrazovka Výsledky losování ukazují, do kdy jsou výsledky u každé hry zvlášť — dřív „Výsledky mám do 13. 10.“ platilo jen pro hru, která dorazila nejdřív; když losování podle rozvrhu už proběhlo a výsledky chybí, aplikace to napíše (např. „Eurojackpot 13. 10. 2026 zatím není“) spolu s tím, kdy server naposledy kontroloval a kdy se stahovalo do telefonu (aplikace)
- Server se na Eurojackpot ptá od 21:00 místo 22:00 — losuje se mezi 20 a 21 hodinou a v úterý ho dosud o hodinu předbíhaly Euromiliony (backend)

## [0.12.1] – 2026-10-14

### Opraveno
- Tabulka výher má zvlášť sloupec Pořadí (1., 2., …) a Uhodnuto (5+2) — dřív stálo „5+2“ ve sloupci Pořadí; počty výherců jsou nadepsané „Výherců v ČR“ a u Eurojackpotu a Euromilionů poznámka vysvětluje, že výherní listina zahraniční výherce neuvádí, takže 0 v 1. pořadí neznamená, že nikdo nevyhrál (aplikace)

## [0.12.0] – 2026-10-10

### Přidáno
- Nové výsledky tiketů zůstávají v panelu nahoře, dokud je neoznačíte jako přečtené — i po zavření aplikace; panel ukáže tiket, datum slosování a výhru, nebo že výsledek ještě není konečný (aplikace)
- Nová výhra se ukáže v dialogu, který počká, až dokončíte zadávání nebo úpravu tiketu; „Později“ ji nechá v panelu (aplikace)
- Další → Nastavení: dialog výher lze vypnout a výhry pak vidět jen v panelu (aplikace)

### Změněno
- Krátké hlášení o vyhodnoceném tiketu nahradil panel nových výsledků (aplikace)
- Nabídka akcí tiketu a potvrzení smazání jsou jednotné dialogy; za otevřeným dialogem nejde nic omylem ovládat a systémové Zpět ho nejdřív zavře (aplikace)
- Když se stažení výsledků nepovede, upozornění nahoře nabídne Zkusit znovu a jde zavřít (aplikace)
- Lepší ovládání pro čtečku obrazovky a klávesnici: chyby a hlášení se ohlásí, záložky Výsledků losování jdou přepínat šipkami (aplikace)

### Opraveno
- Chyba importu souboru zůstane vidět a soubor jde vybrat znovu (aplikace)

## [0.11.0] – 2026-10-08

### Přidáno
- Když nové výsledky vyhodnotí tiket, který čekal na slosování, aplikace to na pár sekund oznámí krátkým hlášením nad spodní navigací (aplikace)

### Změněno
- Tiket na jedno slosování ukazuje v detailu slosování rovnou — vsazená čísla se shodami, výhry a tabulku výher bez rámečků, filtru a historie; tiket před slosováním ukáže vsazená čísla bez rámečku (aplikace)
- Souhrn Vsazeno, Výhra a Bilance je menší a barevný jako seznam tiketů: výhra zeleně, nula tlumeně, nekonečný výsledek barvou důrazu; bilance se ziskem zeleně, s výhrou nižší než vsazeno barvou důrazu a bez výhry červeně; tiket před slosováním ukazuje „--- Kč“; totéž v Přehledu (aplikace)
- Slosování v historii tiketu vypadají jako karty v seznamu tiketů: datum a částka v barvě výsledku, neúplně vyhodnocené s orámováním (aplikace)

## [0.10.1] – 2026-10-04

### Opraveno
- Kód Extra 6, Šance ani Eurošance se z fotky nevyplní, když je na tiketu za ním NE — nevsazená doplňková hra se tak nevyhodnocuje ani nepočítá do ceny; když se ANO/NE přečíst nepodaří, formulář kód vyplní a upozorní, ať ho uživatel u NE smaže (aplikace)
- U Sportky ukazuje detail slosování shody každého tahu zvlášť (1. tah, 2. tah) — dřív sloučil čísla padlá v obou tazích, takže sloupec se třemi čísly v jednom tahu a dvěma jinými ve druhém vypadal jako pět shod; vypočtené výhry to neovlivnilo (aplikace)
- Tentýž tiket se nedá uložit dvakrát: tiket se stejnými sloupci na stejné slosování (třeba druhý sken, když první nepřečetl čárový kód) se neuloží a aplikace nabídne „Nahradit uložený tiket“; platí i pro virtuální tikety, kód doplňkové hry nerozhoduje; duplicity uložené dřív jsou v seznamu označené a detail vyzve jednu z nich smazat (aplikace)
- Cena spočítaná z ceníku se při uložení tiketu už neukládá napevno — počítá se vždy z aktuálního počtu sloupců a slosování; uložená je jen cena z papíru nebo ručně zadaná (aplikace)
- Když cena tiketu nesedí s ceníkem, detail ukáže rozpis (sloupce, doplňková hra, slosování), upozorní, na kolik slosování cena vychází — nejčastěji jde o špatně přečtený počet slosování — a nabídne Použít cenu podle ceníku (aplikace)

## [0.10.0] – 2026-10-03

### Změněno
- V seznamu tiketů je termín bez „od“ a „do“: jedno slosování jen datem, víc slosování rozsahem „8. 9. 2026 – 15. 9. 2026“ a virtuální tiket bez konce „8. 9. 2026 – …“ (aplikace)

### Přidáno
- Tiket jde zkontrolovat bez uložení: nad tlačítkem Zkontrolovat tiket je volba „Uložit mezi mé tikety“ (výchozí) nebo „Pouze kontrola bez uložení“; tiket se pak drží jen v paměti a odchodem z výsledku se zapomene, jde ho ale ještě uložit; kontrola se neprovede, dokud tiket nebyl slosován, a jde i za období od–do (aplikace)
- V nabídce Přidat tiket je pod Vyfotit tiket volba Vložit z obrázku — tiket se přečte z fotky nebo skenu vybraného v galerii stejně jako po vyfocení; aplikace přitom nepotřebuje přístup ke galerii (aplikace)
- U každého slosování v historii tiketu jde rozbalit „Tabulka výher“ s vylosovanými čísly a výhrami toho tahu, stejně jako ve Výsledcích losování (aplikace)

## [0.9.1] – 2026-10-01

### Změněno
- Výsledky losování mají dvě záložky: Přehled s vylosovanými čísly a výhrami a Správa se stahováním, stavem serveru a importem ze souboru (aplikace)

## [0.9.0] – 2026-10-01

### Přidáno
- Výsledky losování ukazují vylosovaná čísla všech her i s tabulkami výher, včetně Extra 6, Šance a Eurošance; tahy jdou filtrovat podle hry a dohledat podle data (aplikace)

## [0.8.2] – 2026-10-01

### Změněno
- V seznamu tiketů je u každého tiketu napřed datum, pak počet slosování a až nakonec počet sloupců (aplikace)

### Opraveno
- Systémové gesto nebo tlačítko „zpět“ vrací na předchozí obrazovku, místo aby aplikaci zavřelo; z úvodního seznamu tiketů ji zavře jako dřív (aplikace)

## [0.8.1] – 2026-09-30

### Změněno
- Seznam tiketů ukazuje u každého tiketu jen částku: výhru zeleně, „0 Kč“ tlumeně a tiket, který čeká na slosování nebo ještě nemá všechna slosování vyhodnocená, s dosavadní částkou nebo „--- Kč“ v barevném rámečku (aplikace)

## [0.8.0] – 2026-09-30

### Změněno
- Seznam tiketů si pamatuje typ tiketu, název a seskupení z filtru i po zavření aplikace; Aktuální/Archiv začíná vždy na aktuálních (aplikace)
- Řádek v seznamu tiketů je kratší: výsledek je vpravo vedle názvu hry, název tiketu a „Virtuální“ jsou barevně odlišené štítky pod ním a u úplně vyhodnoceného tiketu už nesvítí „Vyhodnoceno“ — poznámka se ukáže, jen když je na co upozornit (aplikace)
- Výhry v Extra 6 a Eurošanci se spočítají i u slosování před zářím 2025 — dřív u nich stálo „chybí sazby“ a tiket se tvářil jako nedovyhodnocený; u Extra 6 před 29. 3. 2024 platí tehdejší vyšší částky a sousední číslo nevyhrává (aplikace)
- Sazby Extra 6 od 10. 10. 2014 ve dvou obdobích a Eurošance od 16. 6. 2013, dohledané v herních plánech (backend)

## [0.7.1] – 2026-09-24

### Změněno
- Filtr seznamu tiketů (Aktuální/Archiv, typ tiketu, název a seskupení) je schovaný pod rozbalovacím řádkem, který i zavřený ukazuje, co je vybráno (aplikace)
- Volba „Vyfotit tiket“ otevře rovnou fotoaparát; rada k focení je už v nabídce a po zrušení snímku nabídne obrazovka „Vyfotit znovu“ (aplikace)
- Tiket, který ještě nebyl slosován, místo výhry 0 Kč a záporné bilance napíše, že se čeká na slosování; když slosování proběhlo a jen chybí výsledky, odkáže na jejich aktualizaci (aplikace)
- Tlačítko Zpět z formuláře po vyfocení tiketu už znovu neotevírá fotoaparát (aplikace)
- Vsazená čísla v detailu tiketu jsou v přehledných dlaždicích jako v historii slosování a číslo sloupce je od nich viditelně oddělené (aplikace)

## [0.7.0] – 2026-09-22

### Přidáno
- Tikety lze pojmenovat při přidání i dodatečně v detailu; pole nabízí už použité názvy a opětovný sken pojmenování zachová (aplikace)
- Seznam podporuje filtr a seskupení podle názvu napříč hrami, přehled ukazuje společné sázky, výhry a bilanci jednotlivých skupin včetně archivovaných tiketů a odkazem otevře tikety skupiny v seznamu (aplikace)

## [0.6.0] – 2026-09-19

### Změněno
- Navigace má tři položky — Tikety, Přehled a Další; focení, ruční zadání i sken samotného kódu jsou pod tlačítkem „+ Přidat tiket“ a výsledky s informacemi o aplikaci pod „Další“ (aplikace)
- Seznam tiketů má přepínač Aktuální/Archiv a filtr podle typu tiketu; řádek napřed řekne výhru nebo že výhra není a teprve pod tím stav vyhodnocení (aplikace)
- Detail tiketu má všechny akce pod jednou nabídkou, vsazená čísla a údaje o tiketu sbalené a historii slosování s filtrem Všechna/Výherní/Neúplná po dvaceti řádcích (aplikace)
- Smazání tiketu, úprava ceny i rozsahu hlásí výsledek přímo v detailu a tlačítka jsou během ukládání zablokovaná (aplikace)

### Přidáno
- Cenu tiketu jde upravit přímo v detailu; prázdné pole vrátí cenu podle ceníku (aplikace)
- Přesun tiketu do archivu jde hned vrátit tlačítkem „Zpět“ (aplikace)

### Opraveno
- Po neúspěšném uložení změny už v detailu tiketu nezůstane svítit hláška o úspěchu té předchozí akce (aplikace)
- Tiket, který ještě běží a zatím nic nevyhrál, se v seznamu popíše „zatím bez výhry“ místo „Výsledek zatím neúplný“, což vypadalo jako chyba (aplikace)
- Chyba ve formuláři ručního zadání se vypíše jednou u svého pole, ne podruhé ještě v souhrnu pod formulářem (aplikace)
- Neúplné datum ve sbalené sekci „Rozsah kontroly“ už tlačítko „Zkontrolovat tiket“ neumlčí — sekce se rozbalí a ukáže, co je špatně (aplikace)
- Nápověda k ceně u virtuálního tiketu mluví o ceně za jedno slosování, tedy o tom, co se do pole opravdu zadává; dřív ukazovala cenu celého papírového tiketu (aplikace)
- Generátor screenshotů počká na prvek, než na něj klikne, takže přes líně načítané obrazovky nespadne na nesrozumitelné chybě (build)

## [0.5.0] – 2026-09-17

### Přidáno
- Cena tiketu se spočítá podle ceníku Allwynu: ručně zadaný tiket ji má předvyplněnou a u ceny přečtené z fotky aplikace upozorní, když nesedí s počtem sloupců, doplňkovou hrou a počtem slosování (aplikace)
- Virtuální tiket bez zadané ceny za slosování počítá vsazenou částku podle ceníku platného v den každého slosování, takže starší slosování Sportky stojí 20 Kč a novější 30 Kč (aplikace)
- Ceník sázek od roku 2012 opsaný z herních plánů je součástí balíku s výsledky jako `ceny` (backend)

## [0.4.0] – 2026-09-15

### Přidáno
- Hra se z fotky tiketu pozná sama — z čárového kódu, popisku doplňkové hry, loga a hlavičky; když si aplikace není jistá, zeptá se po fotce a tentýž snímek přečte znovu (aplikace)
- Sken samotného čárového kódu předvybere ve formuláři správnou hru (aplikace)
- Tiket vsazený jen na některé dny slosování má dny ve formuláři předvyplněné podle řádku SLOSOVÁNÍ na tiketu (aplikace)
- Tiket na jedno slosování má ve formuláři předvyplněný den podle data, i při ručním zadání (aplikace)

### Opraveno
- Sériové číslo se přečte i z čárového kódu tiketu bez karty Allwyn Klub; dřív se u takového tiketu nepřečetlo vůbec (aplikace)
- Z fotky tiketu Euromilionů se přečte počet slosování (aplikace)
- Z fotky staršího tiketu Sazky se přečte datum slosování s rokem na dvě číslice (aplikace)

## [0.3.1] – 2026-09-14

### Změněno
- Smazání tiketu se potvrzuje v okně uprostřed obrazovky místo rámečku na konci stránky; výchozí volba je „Ponechat“, takže tiket omylem nesmažeš (aplikace)

## [0.3.0] – 2026-09-14

### Přidáno
- Rozsah kontroly tiketu: začátek jde posunout do minulosti a konec smazat, takže se tiket se stejnými čísly kontroluje zpětně i s každým dalším losováním; takový tiket nese štítek „virtuální“ (aplikace)
- Kontrolu bez konce jde v detailu tiketu ukončit k vybranému datu, znovu pustit nebo rozsah upravit; slosování bez výhry jsou u virtuálního tiketu sbalená (aplikace)
- Když se stejná sázka kontroluje dvěma tikety na stejná slosování, aplikace upozorní, že se výhry i vsazené částky započítají dvakrát (aplikace)
- Obrazovka Přehled s koláčovými grafy vsazeno × vyhráno — celkem a zvlášť pro Eurojackpot, Sportku a Euromiliony (aplikace)

## [0.2.1] – 2026-09-14

### Opraveno
- Ruční zadání tiketu už po otevření nehlásí chyby prázdného sloupce; chyba pole se ukáže až po jeho opuštění nebo po stisku „Zkontrolovat tiket“ a řekne, ve kterém sloupci je (aplikace)
- Čísla, která rozpoznávač z fotky slepí dohromady (třeba euročísla „0203“ nebo „03NT“), se rozdělí po dvojicích místo toho, aby se ztratila; jednociferné číslo se označí k ověření, protože na tiketu je vždy dvojice číslic (aplikace)
- Datum losování se z fotky přečte i s běžnými záměnami písmen za číslice a bere se z řádku SLOSOVÁNÍ, ne z jiného data na tiketu (aplikace)
- Když se datum z fotky nepřečte, formulář už nepředvyplní dnešek, ale upozorní na to — tiket by se jinak vyhodnotil proti jinému tahu (aplikace)

### Přidáno
- Ve formuláři po focení jde rozbalit, co rozpoznávač z fotky přečetl mimo sloupce; zůstává jen na obrazovce a nikam se neukládá (aplikace)

## [0.2.0] – 2026-09-13

### Přidáno
- Backend v PHP pro levný sdílený hosting: sám hlídá nová losování a vystavuje výsledky jako statické soubory, které si aplikace stáhne celé — bez jediné informace o tom, jaké tikety kdo drží (backend)
- Rozvrh dotazů na Allwyn: v den losování se backend ptá každou hodinu, jen dokud výsledek i s tabulkou výher nemá; v den bez losování neudělá jediný dotaz (backend)
- Parser výherní listiny přepsaný do PHP; backend je jediný zdroj výsledků a desktopový fetcher v TypeScriptu končí (backend)
- Výsledky losování se po otevření aplikace stáhnou samy a na obrazovce výsledků je tlačítko „Stáhnout výsledky“; import souboru zůstává jako záloha (aplikace)
- Aplikace stahuje vždy všechny výsledky, pro každého stejně — na server nejde žádné vsazené číslo, sériové číslo tiketu ani nic, podle čeho by se dalo poznat, kdo se ptá (aplikace)
- V patičce je vidět, kdy server naposledy kontroloval losování a jestli se u některé hry ještě čeká na tabulku výher (aplikace)
- Euromiliony: tiket jde vyfotit i zadat ručně (7 čísel z 35 a 1 z 5) a aplikace ho vyhodnotí včetně Eurošance proti tabulce výher konkrétního tahu (aplikace)
- Backend čte a publikuje Euromiliony včetně archivu listin od roku 2013 a pevných výher Eurošance; formát výsledků je ve verzi 2 (backend)
- Při zadání tiketu jde vybrat, na které dny losování platí — Sportka středa, pátek, neděle, Eurojackpot úterý, pátek, Euromiliony úterý, sobota; tiket jen na neděle se tak vyhodnotí proti nedělním tahům, ne proti všem po sobě (aplikace)

### Změněno
- Aplikace žádá o přístup k internetu, ale spojit se umí jedině se serverem výsledků — jinam systém šifrované spojení nepustí; Googlí vrstva pro odesílání záznamů z ML Kitu je z aplikace odstraněná (aplikace)
- Import výsledků ukládá jen nové tahy místo přepisu celého seznamu (aplikace)
- Výsledky hry, kterou aplikace nezná, se při stažení přeskočí a zbytek se načte — přidání další hry na serveru už aplikaci nerozbije (aplikace)
- Import souboru počítá s ročním balíkem ze serveru výsledků; hlášky už neodkazují na desktopový fetcher (aplikace)
- Repozitář rozdělený na tři nezávislé části — `backend/`, `mobil/` a `nastroje/` — bez sdíleného kódu a s vlastními testy (build)

### Opraveno
- Výhra v Šanci nebo v Extra 6 se popisuje česky („trojčíslí“) místo klíčem z modelu („pořadí trojcisli“) (aplikace)
- V seznamu tiketů je zase název hry vlevo a částka vpravo; mřížka je stavěla obráceně (aplikace)
- Počet sloupců se skloňuje — „1 sloupec“, „3 sloupce“, „5 sloupců“ (aplikace)

## [0.1.1] – 2026-09-10

### Opraveno
- Balíček AAB pro Google Play jde vůbec sestavit: rozdělení APK podle architektur se se sestavením bundlu nesnese a build na něm padal (build)

## [0.1.0] – 2026-09-09

### Přidáno
- Vyfocení tiketu: jedna fotka přečte čísla ve sloupcích, doplňkovou hru Extra 6 i sériové číslo z čárového kódu (aplikace)
- Sken samotného čárového kódu pro případ, že fotka kód nezachytí nebo snímek pořizovat nechceš (aplikace)
- Ruční zadání tiketu, když se ho nepodaří přečíst ani jedním způsobem (aplikace)
- Vyhodnocení Eurojackpotu a Sportky včetně doplňkových her Extra 6 a Šance (jádro)
- Výherní částky Eurojackpotu se berou z tabulky konkrétního tahu, protože jsou totalizátorové a nedají se spočítat dopředu (jádro)
- Seznam tiketů se souhrnem výhry a detail s rozpisem po sloupcích a jednotlivých losováních (aplikace)
- Bilance tiketu: kolik stál a kolik zatím vynesl (aplikace, jádro)
- Import výsledků losování ze souboru — aplikace si o ně sama nikam nechodí (aplikace)
- Obrazovka „O aplikaci“ s číslem verze, historií změn a přehledem toho, co aplikace o uživateli neví (aplikace)
- Šifrovaná databáze SQLCipher s klíčem v Android Keystore (aplikace)
- Aplikace nemá oprávnění k síti, takže se provozovatel loterie nemá jak dozvědět, že zrovna ty sázíš nebo jsi vyhrál (aplikace)
- Snímek pořízený pro rozpoznání textu žije jen v privátní cache, maže se i při chybě a do galerie se nedostane (aplikace)
- Číslo klubové karty, které je v čárovém kódu čitelné, se rovnou zahazuje — neukládá se ani nezobrazuje (aplikace)
- Fetcher: stahování veřejných výherních listin Allwyn za období a převod na JSON pro import do aplikace (fetcher)
- Výsledky losování za roky 2021 až 2026, celkem 1190 tahů, verzované přímo v repozitáři (fetcher)
