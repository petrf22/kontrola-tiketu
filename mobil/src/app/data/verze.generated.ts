// Generováno nastroje/verze/sync.mjs z kořenového VERSION a CHANGELOG.md — needituj ručně.
// Zobrazuje obrazovka "O aplikaci" (mobil/src/app/obrazovky/o-aplikaci.ts). Jsou tu jen
// položky týkající se aplikace; ostatní změny zůstávají v CHANGELOG.md.

export interface SekceZmen {
  readonly nazev: string;
  readonly polozky: readonly string[];
}

export interface Vydani {
  readonly verze: string;
  readonly datum: string;
  readonly sekce: readonly SekceZmen[];
}

export const VERZE = '1.4.4';

/** Nejnovější vydání první. */
export const HISTORIE: readonly Vydani[] = [
  {
    verze: '1.4.4',
    datum: '2026-12-31',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Přehled je kratší: místo karet jednotlivých názvů má jeden souhrn, který se řídí volbou „Název tiketu“ — „Vše“ ukáže společný součet, vybraný název jen své částky, podíl na člena, počet tiketů, grafy a odkaz na své tikety',
          'Volba všech tiketů ve filtru názvu se jmenuje „Vše“, protože zahrnuje i tikety bez názvu',
          'Blok s jackpoty na Přehledu a Výsledcích losování má nadpis „Příště se hraje o“',
          'Sloupce v detailu tiketu vypadají po slosování stejně jako před ním včetně čísla sloupce, přibudou jen shody a pořadí výhry',
        ],
      },
    ],
  },
  {
    verze: '1.4.3',
    datum: '2026-12-26',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Tiket vsazený na mimořádné slosování Sportky (Štědrý den, Silvestr) čeká na svůj den, i když výsledek ještě není — dřív ho aplikace do té doby ukazovala na nejbližší pravidelné slosování; formulář u něj místo výběru dnů napíše, že platí jen na tento den',
          'Mimořádné slosování se nezapočítá běžnému tiketu na víc slosování ani virtuálnímu tiketu, protože se na ně sází zvlášť; tiketům přes 24. 12. 2026 se výsledek přepočítá',
          'Fotka tiketu s dnem `(ČT)` v hlavičce už nebrání rozpoznání hry',
        ],
      },
    ],
  },
  {
    verze: '1.4.2',
    datum: '2026-12-23',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Seznam tiketů otevřený přes noc se po návratu do aplikace přeřadí podle nového dne — včerejší tiket už nezůstane nad těmi, které na slosování teprve čekají; podle nového dne se v seznamu i v detailu řídí také text o čekání na slosování',
          'Virtuální tiket s koncem kontroly v daleké budoucnosti, třeba po překlepu v roce, už nezdržuje řazení seznamu',
        ],
      },
    ],
  },
  {
    verze: '1.4.1',
    datum: '2026-12-23',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Tikety se v seznamu řadí podle data slosování místo data uložení: nahoře jsou ty, které na slosování teprve čekají, od nejbližšího, pod nimi odlosované od nejnovějšího — tiket koupený dopředu tak nezapadne; při seskupení podle názvu platí pořadí uvnitř skupin',
          'Částky na nejbližší slosování jsou na Přehledu a Výsledcích losování barevně zvýrazněné',
        ],
      },
    ],
  },
  {
    verze: '1.4.0',
    datum: '2026-12-19',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Přehled a Výsledky losování ukazují, o kolik se hraje na nejbližším slosování — jackpot Eurojackpotu a Euromilionů, u Sportky jackpot 1. pořadí a Superjackpot; částky jsou z výherní listiny posledního staženého slosování, takže fungují i bez internetu, a ve webové verzi jsou na Výsledcích losování',
        ],
      },
    ],
  },
  {
    verze: '1.3.3',
    datum: '2026-12-13',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Čárka, tečka nebo pomlčka mezi čísly sloupce se při psaní rovnou změní na mezeru, takže je vidět, že čísla oddělila',
        ],
      },
    ],
  },
  {
    verze: '1.3.2',
    datum: '2026-12-11',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Tiket s dvoucifernou cenou (třeba 30 nebo 60 Kč za jedno slosování) se z fotky přečte správně — řádek s datem a cenou už nevypadá jako další sloupec s číslem 30 a cena se doplní',
        ],
      },
    ],
  },
  {
    verze: '1.3.1',
    datum: '2026-12-11',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Čísla sloupce jde oddělit i čárkou, tečkou nebo pomlčkou — číselná klávesnice Samsungu nemá mezeru, takže tikety na ní nešly zadat ani opravit',
        ],
      },
    ],
  },
  {
    verze: '1.3.0',
    datum: '2026-11-29',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Dva ručně zadané tikety se stejnými hlavními a jinými euročísly se už nepřepíšou — každý ruční tiket má vlastní identifikátor',
          'Tiket se vyhodnotí jen na slosování, na která platí: starý papír nedostane výsledek z jiného roku a období bez výsledků se počítá jako chybějící, ne jako jistá nula',
          'Vsazená Šance bez výsledku ukáže „čeká na výsledek Šance“ místo konečné nuly a u starých losování bez sedmého pořadí už sousední číslice nevyhrává',
          'Losování, která se nekonala, aplikace z balíku pozná a nečeká na ně',
          'Výsledky se před uložením kontrolují celé a ukládají najednou; ručně naimportovaný starší soubor už nezablokuje aktualizaci ze serveru',
          'Doskenování kódu po fotce i fotka po kódu zachová datum, opravená čísla i režim uložení a nový tiket nepřevezme sériové číslo předchozího',
          'Kamera po odchodu ze skenu nezůstane běžet a pozdě dokončený sken nezmění nový formulář',
          'Dočasné fotky tiketu se uklidí i po přerušení aplikace',
          'Když fotka vynechá sloupec, formulář ho ukáže jako chybějící místo tichého přečíslování',
          'Chyba čtení databáze při startu se ukáže česky a jde zkusit znovu',
          'Datum tiketu se v cizí časové zóně neposune o den a co už se vylosovalo, se počítá podle pražského času',
          'Dělená výhra v I. pořadí Extra 6 se ukazuje jako horní odhad vedle potvrzené částky',
        ],
      },
    ],
  },
  {
    verze: '1.2.2',
    datum: '2026-11-29',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Chybějící výsledky losování se už neztratí: aplikace si je po aktualizaci znovu načte ze serveru, nezapomene je po importu výsledků jen jedné hry ani při pádu uprostřed ukládání',
          'Tiket na losování bez výsledků se při hledání duplicit neposune na pozdější losování, takže nebrání uložení jiného tiketu',
        ],
      },
    ],
  },
  {
    verze: '1.2.1',
    datum: '2026-11-28',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Když výsledky jednoho slosování chybí, ale pozdější už jsou, tiket se na ně nevyhodnotí jako konečný a nepřeskočí na pozdější losování; patička chybějící losování ohlásí',
        ],
      },
    ],
  },
  {
    verze: '1.2.0',
    datum: '2026-11-19',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Skupinové sázení: tiket nese počet členů, kteří se dělí o vklad i výhru; počet se zapamatuje k názvu („Práce“) a při zadání dalšího tiketu téhož názvu se předvyplní',
          'Detail, seznam a přehled ukazují vklad, výhru a bilanci na jednoho člena, přehled i „Můj podíl“ přes všechny skupinové tikety',
        ],
      },
    ],
  },
  {
    verze: '1.1.4',
    datum: '2026-10-21',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Když zavřete fotoaparát nebo výběr obrázku bez fotky, aplikace už neukáže anglickou chybu „User cancelled photos app“ — zůstane jen nabídka vyfotit znovu',
          'Chyby fotoaparátu, čtečky čárového kódu a databáze se ukazují česky, například když telefon nepovolí přístup ke kameře',
        ],
      },
    ],
  },
  {
    verze: '1.1.3',
    datum: '2026-10-21',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Obrysová tlačítka mají výraznější okraj, v tmavém režimu jsou lépe vidět; „Přesto uložit mezi mé tikety“ je přes celou šířku a odliší se od upozornění',
          'Nabídka „Máš další tiket?“ se ukáže i po uložení nového tiketu, takže jde fotit tikety po sobě i s ukládáním',
        ],
      },
    ],
  },
  {
    verze: '1.1.2',
    datum: '2026-10-19',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Po kontrole bez uložení vidíte cenu tiketu, výhru a bilanci hned pod názvem hry; upozornění, že tiket není uložený, je až pod nabídkou dalšího tiketu a je označené jako varování, ne jako chyba',
          'Tlačítka mají v celé aplikaci jednotný vzhled jako volby na Přidat tiket; plnou barvu má jen hlavní akce obrazovky a „Akce tiketu“ je v detailu vpravo',
        ],
      },
    ],
  },
  {
    verze: '1.1.1',
    datum: '2026-10-16',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Tlačítko „Vyfotit další tiket“ po kontrole bez uložení už je čitelné — text splýval s pozadím',
        ],
      },
    ],
  },
  {
    verze: '1.1.0',
    datum: '2026-10-16',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Po kontrole bez uložení můžete rovnou vyfotit další tiket (nebo ho načíst z obrázku či zadat ručně) a kontrolovat tak několik tiketů po sobě, aniž by se ukládaly; Zpět vede vždy na Přidat tiket',
        ],
      },
    ],
  },
  {
    verze: '1.0.2',
    datum: '2026-10-15',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Volba „Pouze kontrola bez uložení“ už nerozbaluje sekci „Rozsah kontroly“ — ta se otevře sama, jen když tiket kontrolujete za jiné období než na papíře',
        ],
      },
    ],
  },
  {
    verze: '1.0.0',
    datum: '2026-10-14',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Patička i obrazovka Výsledky losování ukazují, do kdy jsou výsledky u každé hry zvlášť — dřív „Výsledky mám do 13. 10.“ platilo jen pro hru, která dorazila nejdřív; když losování podle rozvrhu už proběhlo a výsledky chybí, aplikace to napíše (např. „Eurojackpot 13. 10. 2026 zatím není“) spolu s tím, kdy server naposledy kontroloval a kdy se stahovalo do telefonu',
        ],
      },
    ],
  },
  {
    verze: '0.12.1',
    datum: '2026-10-14',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Tabulka výher má zvlášť sloupec Pořadí (1., 2., …) a Uhodnuto (5+2) — dřív stálo „5+2“ ve sloupci Pořadí; počty výherců jsou nadepsané „Výherců v ČR“ a u Eurojackpotu a Euromilionů poznámka vysvětluje, že výherní listina zahraniční výherce neuvádí, takže 0 v 1. pořadí neznamená, že nikdo nevyhrál',
        ],
      },
    ],
  },
  {
    verze: '0.12.0',
    datum: '2026-10-10',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Nové výsledky tiketů zůstávají v panelu nahoře, dokud je neoznačíte jako přečtené — i po zavření aplikace; panel ukáže tiket, datum slosování a výhru, nebo že výsledek ještě není konečný',
          'Nová výhra se ukáže v dialogu, který počká, až dokončíte zadávání nebo úpravu tiketu; „Později“ ji nechá v panelu',
          'Další → Nastavení: dialog výher lze vypnout a výhry pak vidět jen v panelu',
        ],
      },
      {
        nazev: 'Změněno',
        polozky: [
          'Krátké hlášení o vyhodnoceném tiketu nahradil panel nových výsledků',
          'Nabídka akcí tiketu a potvrzení smazání jsou jednotné dialogy; za otevřeným dialogem nejde nic omylem ovládat a systémové Zpět ho nejdřív zavře',
          'Když se stažení výsledků nepovede, upozornění nahoře nabídne Zkusit znovu a jde zavřít',
          'Lepší ovládání pro čtečku obrazovky a klávesnici: chyby a hlášení se ohlásí, záložky Výsledků losování jdou přepínat šipkami',
        ],
      },
      {
        nazev: 'Opraveno',
        polozky: [
          'Chyba importu souboru zůstane vidět a soubor jde vybrat znovu',
        ],
      },
    ],
  },
  {
    verze: '0.11.0',
    datum: '2026-10-08',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Když nové výsledky vyhodnotí tiket, který čekal na slosování, aplikace to na pár sekund oznámí krátkým hlášením nad spodní navigací',
        ],
      },
      {
        nazev: 'Změněno',
        polozky: [
          'Tiket na jedno slosování ukazuje v detailu slosování rovnou — vsazená čísla se shodami, výhry a tabulku výher bez rámečků, filtru a historie; tiket před slosováním ukáže vsazená čísla bez rámečku',
          'Souhrn Vsazeno, Výhra a Bilance je menší a barevný jako seznam tiketů: výhra zeleně, nula tlumeně, nekonečný výsledek barvou důrazu; bilance se ziskem zeleně, s výhrou nižší než vsazeno barvou důrazu a bez výhry červeně; tiket před slosováním ukazuje „--- Kč“; totéž v Přehledu',
          'Slosování v historii tiketu vypadají jako karty v seznamu tiketů: datum a částka v barvě výsledku, neúplně vyhodnocené s orámováním',
        ],
      },
    ],
  },
  {
    verze: '0.10.1',
    datum: '2026-10-04',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Kód Extra 6, Šance ani Eurošance se z fotky nevyplní, když je na tiketu za ním NE — nevsazená doplňková hra se tak nevyhodnocuje ani nepočítá do ceny; když se ANO/NE přečíst nepodaří, formulář kód vyplní a upozorní, ať ho uživatel u NE smaže',
          'U Sportky ukazuje detail slosování shody každého tahu zvlášť (1. tah, 2. tah) — dřív sloučil čísla padlá v obou tazích, takže sloupec se třemi čísly v jednom tahu a dvěma jinými ve druhém vypadal jako pět shod; vypočtené výhry to neovlivnilo',
          'Tentýž tiket se nedá uložit dvakrát: tiket se stejnými sloupci na stejné slosování (třeba druhý sken, když první nepřečetl čárový kód) se neuloží a aplikace nabídne „Nahradit uložený tiket“; platí i pro virtuální tikety, kód doplňkové hry nerozhoduje; duplicity uložené dřív jsou v seznamu označené a detail vyzve jednu z nich smazat',
          'Cena spočítaná z ceníku se při uložení tiketu už neukládá napevno — počítá se vždy z aktuálního počtu sloupců a slosování; uložená je jen cena z papíru nebo ručně zadaná',
          'Když cena tiketu nesedí s ceníkem, detail ukáže rozpis (sloupce, doplňková hra, slosování), upozorní, na kolik slosování cena vychází — nejčastěji jde o špatně přečtený počet slosování — a nabídne Použít cenu podle ceníku',
        ],
      },
    ],
  },
  {
    verze: '0.10.0',
    datum: '2026-10-03',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'V seznamu tiketů je termín bez „od“ a „do“: jedno slosování jen datem, víc slosování rozsahem „8. 9. 2026 – 15. 9. 2026“ a virtuální tiket bez konce „8. 9. 2026 – …“',
        ],
      },
      {
        nazev: 'Přidáno',
        polozky: [
          'Tiket jde zkontrolovat bez uložení: nad tlačítkem Zkontrolovat tiket je volba „Uložit mezi mé tikety“ (výchozí) nebo „Pouze kontrola bez uložení“; tiket se pak drží jen v paměti a odchodem z výsledku se zapomene, jde ho ale ještě uložit; kontrola se neprovede, dokud tiket nebyl slosován, a jde i za období od–do',
          'V nabídce Přidat tiket je pod Vyfotit tiket volba Vložit z obrázku — tiket se přečte z fotky nebo skenu vybraného v galerii stejně jako po vyfocení; aplikace přitom nepotřebuje přístup ke galerii',
          'U každého slosování v historii tiketu jde rozbalit „Tabulka výher“ s vylosovanými čísly a výhrami toho tahu, stejně jako ve Výsledcích losování',
        ],
      },
    ],
  },
  {
    verze: '0.9.1',
    datum: '2026-10-01',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Výsledky losování mají dvě záložky: Přehled s vylosovanými čísly a výhrami a Správa se stahováním, stavem serveru a importem ze souboru',
        ],
      },
    ],
  },
  {
    verze: '0.9.0',
    datum: '2026-10-01',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Výsledky losování ukazují vylosovaná čísla všech her i s tabulkami výher, včetně Extra 6, Šance a Eurošance; tahy jdou filtrovat podle hry a dohledat podle data',
        ],
      },
    ],
  },
  {
    verze: '0.8.2',
    datum: '2026-10-01',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'V seznamu tiketů je u každého tiketu napřed datum, pak počet slosování a až nakonec počet sloupců',
        ],
      },
      {
        nazev: 'Opraveno',
        polozky: [
          'Systémové gesto nebo tlačítko „zpět“ vrací na předchozí obrazovku, místo aby aplikaci zavřelo; z úvodního seznamu tiketů ji zavře jako dřív',
        ],
      },
    ],
  },
  {
    verze: '0.8.1',
    datum: '2026-09-30',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Seznam tiketů ukazuje u každého tiketu jen částku: výhru zeleně, „0 Kč“ tlumeně a tiket, který čeká na slosování nebo ještě nemá všechna slosování vyhodnocená, s dosavadní částkou nebo „--- Kč“ v barevném rámečku',
        ],
      },
    ],
  },
  {
    verze: '0.8.0',
    datum: '2026-09-30',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Seznam tiketů si pamatuje typ tiketu, název a seskupení z filtru i po zavření aplikace; Aktuální/Archiv začíná vždy na aktuálních',
          'Řádek v seznamu tiketů je kratší: výsledek je vpravo vedle názvu hry, název tiketu a „Virtuální“ jsou barevně odlišené štítky pod ním a u úplně vyhodnoceného tiketu už nesvítí „Vyhodnoceno“ — poznámka se ukáže, jen když je na co upozornit',
          'Výhry v Extra 6 a Eurošanci se spočítají i u slosování před zářím 2025 — dřív u nich stálo „chybí sazby“ a tiket se tvářil jako nedovyhodnocený; u Extra 6 před 29. 3. 2024 platí tehdejší vyšší částky a sousední číslo nevyhrává',
        ],
      },
    ],
  },
  {
    verze: '0.7.1',
    datum: '2026-09-24',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Filtr seznamu tiketů (Aktuální/Archiv, typ tiketu, název a seskupení) je schovaný pod rozbalovacím řádkem, který i zavřený ukazuje, co je vybráno',
          'Volba „Vyfotit tiket“ otevře rovnou fotoaparát; rada k focení je už v nabídce a po zrušení snímku nabídne obrazovka „Vyfotit znovu“',
          'Tiket, který ještě nebyl slosován, místo výhry 0 Kč a záporné bilance napíše, že se čeká na slosování; když slosování proběhlo a jen chybí výsledky, odkáže na jejich aktualizaci',
          'Tlačítko Zpět z formuláře po vyfocení tiketu už znovu neotevírá fotoaparát',
          'Vsazená čísla v detailu tiketu jsou v přehledných dlaždicích jako v historii slosování a číslo sloupce je od nich viditelně oddělené',
        ],
      },
    ],
  },
  {
    verze: '0.7.0',
    datum: '2026-09-22',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Tikety lze pojmenovat při přidání i dodatečně v detailu; pole nabízí už použité názvy a opětovný sken pojmenování zachová',
          'Seznam podporuje filtr a seskupení podle názvu napříč hrami, přehled ukazuje společné sázky, výhry a bilanci jednotlivých skupin včetně archivovaných tiketů a odkazem otevře tikety skupiny v seznamu',
        ],
      },
    ],
  },
  {
    verze: '0.6.0',
    datum: '2026-09-19',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Navigace má tři položky — Tikety, Přehled a Další; focení, ruční zadání i sken samotného kódu jsou pod tlačítkem „+ Přidat tiket“ a výsledky s informacemi o aplikaci pod „Další“',
          'Seznam tiketů má přepínač Aktuální/Archiv a filtr podle typu tiketu; řádek napřed řekne výhru nebo že výhra není a teprve pod tím stav vyhodnocení',
          'Detail tiketu má všechny akce pod jednou nabídkou, vsazená čísla a údaje o tiketu sbalené a historii slosování s filtrem Všechna/Výherní/Neúplná po dvaceti řádcích',
          'Smazání tiketu, úprava ceny i rozsahu hlásí výsledek přímo v detailu a tlačítka jsou během ukládání zablokovaná',
        ],
      },
      {
        nazev: 'Přidáno',
        polozky: [
          'Cenu tiketu jde upravit přímo v detailu; prázdné pole vrátí cenu podle ceníku',
          'Přesun tiketu do archivu jde hned vrátit tlačítkem „Zpět“',
        ],
      },
      {
        nazev: 'Opraveno',
        polozky: [
          'Po neúspěšném uložení změny už v detailu tiketu nezůstane svítit hláška o úspěchu té předchozí akce',
          'Tiket, který ještě běží a zatím nic nevyhrál, se v seznamu popíše „zatím bez výhry“ místo „Výsledek zatím neúplný“, což vypadalo jako chyba',
          'Chyba ve formuláři ručního zadání se vypíše jednou u svého pole, ne podruhé ještě v souhrnu pod formulářem',
          'Neúplné datum ve sbalené sekci „Rozsah kontroly“ už tlačítko „Zkontrolovat tiket“ neumlčí — sekce se rozbalí a ukáže, co je špatně',
          'Nápověda k ceně u virtuálního tiketu mluví o ceně za jedno slosování, tedy o tom, co se do pole opravdu zadává; dřív ukazovala cenu celého papírového tiketu',
        ],
      },
    ],
  },
  {
    verze: '0.5.0',
    datum: '2026-09-17',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Cena tiketu se spočítá podle ceníku Allwynu: ručně zadaný tiket ji má předvyplněnou a u ceny přečtené z fotky aplikace upozorní, když nesedí s počtem sloupců, doplňkovou hrou a počtem slosování',
          'Virtuální tiket bez zadané ceny za slosování počítá vsazenou částku podle ceníku platného v den každého slosování, takže starší slosování Sportky stojí 20 Kč a novější 30 Kč',
        ],
      },
    ],
  },
  {
    verze: '0.4.0',
    datum: '2026-09-15',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Hra se z fotky tiketu pozná sama — z čárového kódu, popisku doplňkové hry, loga a hlavičky; když si aplikace není jistá, zeptá se po fotce a tentýž snímek přečte znovu',
          'Sken samotného čárového kódu předvybere ve formuláři správnou hru',
          'Tiket vsazený jen na některé dny slosování má dny ve formuláři předvyplněné podle řádku SLOSOVÁNÍ na tiketu',
          'Tiket na jedno slosování má ve formuláři předvyplněný den podle data, i při ručním zadání',
        ],
      },
      {
        nazev: 'Opraveno',
        polozky: [
          'Sériové číslo se přečte i z čárového kódu tiketu bez karty Allwyn Klub; dřív se u takového tiketu nepřečetlo vůbec',
          'Z fotky tiketu Euromilionů se přečte počet slosování',
          'Z fotky staršího tiketu Sazky se přečte datum slosování s rokem na dvě číslice',
        ],
      },
    ],
  },
  {
    verze: '0.3.1',
    datum: '2026-09-14',
    sekce: [
      {
        nazev: 'Změněno',
        polozky: [
          'Smazání tiketu se potvrzuje v okně uprostřed obrazovky místo rámečku na konci stránky; výchozí volba je „Ponechat“, takže tiket omylem nesmažeš',
        ],
      },
    ],
  },
  {
    verze: '0.3.0',
    datum: '2026-09-14',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Rozsah kontroly tiketu: začátek jde posunout do minulosti a konec smazat, takže se tiket se stejnými čísly kontroluje zpětně i s každým dalším losováním; takový tiket nese štítek „virtuální“',
          'Kontrolu bez konce jde v detailu tiketu ukončit k vybranému datu, znovu pustit nebo rozsah upravit; slosování bez výhry jsou u virtuálního tiketu sbalená',
          'Když se stejná sázka kontroluje dvěma tikety na stejná slosování, aplikace upozorní, že se výhry i vsazené částky započítají dvakrát',
          'Obrazovka Přehled s koláčovými grafy vsazeno × vyhráno — celkem a zvlášť pro Eurojackpot, Sportku a Euromiliony',
        ],
      },
    ],
  },
  {
    verze: '0.2.1',
    datum: '2026-09-14',
    sekce: [
      {
        nazev: 'Opraveno',
        polozky: [
          'Ruční zadání tiketu už po otevření nehlásí chyby prázdného sloupce; chyba pole se ukáže až po jeho opuštění nebo po stisku „Zkontrolovat tiket“ a řekne, ve kterém sloupci je',
          'Čísla, která rozpoznávač z fotky slepí dohromady (třeba euročísla „0203“ nebo „03NT“), se rozdělí po dvojicích místo toho, aby se ztratila; jednociferné číslo se označí k ověření, protože na tiketu je vždy dvojice číslic',
          'Datum losování se z fotky přečte i s běžnými záměnami písmen za číslice a bere se z řádku SLOSOVÁNÍ, ne z jiného data na tiketu',
          'Když se datum z fotky nepřečte, formulář už nepředvyplní dnešek, ale upozorní na to — tiket by se jinak vyhodnotil proti jinému tahu',
        ],
      },
      {
        nazev: 'Přidáno',
        polozky: [
          'Ve formuláři po focení jde rozbalit, co rozpoznávač z fotky přečetl mimo sloupce; zůstává jen na obrazovce a nikam se neukládá',
        ],
      },
    ],
  },
  {
    verze: '0.2.0',
    datum: '2026-09-13',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Výsledky losování se po otevření aplikace stáhnou samy a na obrazovce výsledků je tlačítko „Stáhnout výsledky“; import souboru zůstává jako záloha',
          'Aplikace stahuje vždy všechny výsledky, pro každého stejně — na server nejde žádné vsazené číslo, sériové číslo tiketu ani nic, podle čeho by se dalo poznat, kdo se ptá',
          'V patičce je vidět, kdy server naposledy kontroloval losování a jestli se u některé hry ještě čeká na tabulku výher',
          'Euromiliony: tiket jde vyfotit i zadat ručně (7 čísel z 35 a 1 z 5) a aplikace ho vyhodnotí včetně Eurošance proti tabulce výher konkrétního tahu',
          'Při zadání tiketu jde vybrat, na které dny losování platí — Sportka středa, pátek, neděle, Eurojackpot úterý, pátek, Euromiliony úterý, sobota; tiket jen na neděle se tak vyhodnotí proti nedělním tahům, ne proti všem po sobě',
        ],
      },
      {
        nazev: 'Změněno',
        polozky: [
          'Aplikace žádá o přístup k internetu, ale spojit se umí jedině se serverem výsledků — jinam systém šifrované spojení nepustí; Googlí vrstva pro odesílání záznamů z ML Kitu je z aplikace odstraněná',
          'Import výsledků ukládá jen nové tahy místo přepisu celého seznamu',
          'Výsledky hry, kterou aplikace nezná, se při stažení přeskočí a zbytek se načte — přidání další hry na serveru už aplikaci nerozbije',
          'Import souboru počítá s ročním balíkem ze serveru výsledků; hlášky už neodkazují na desktopový fetcher',
        ],
      },
      {
        nazev: 'Opraveno',
        polozky: [
          'Výhra v Šanci nebo v Extra 6 se popisuje česky („trojčíslí“) místo klíčem z modelu („pořadí trojcisli“)',
          'V seznamu tiketů je zase název hry vlevo a částka vpravo; mřížka je stavěla obráceně',
          'Počet sloupců se skloňuje — „1 sloupec“, „3 sloupce“, „5 sloupců“',
        ],
      },
    ],
  },
  {
    verze: '0.1.0',
    datum: '2026-09-09',
    sekce: [
      {
        nazev: 'Přidáno',
        polozky: [
          'Vyfocení tiketu: jedna fotka přečte čísla ve sloupcích, doplňkovou hru Extra 6 i sériové číslo z čárového kódu',
          'Sken samotného čárového kódu pro případ, že fotka kód nezachytí nebo snímek pořizovat nechceš',
          'Ruční zadání tiketu, když se ho nepodaří přečíst ani jedním způsobem',
          'Seznam tiketů se souhrnem výhry a detail s rozpisem po sloupcích a jednotlivých losováních',
          'Bilance tiketu: kolik stál a kolik zatím vynesl',
          'Import výsledků losování ze souboru — aplikace si o ně sama nikam nechodí',
          'Obrazovka „O aplikaci“ s číslem verze, historií změn a přehledem toho, co aplikace o uživateli neví',
          'Šifrovaná databáze SQLCipher s klíčem v Android Keystore',
          'Aplikace nemá oprávnění k síti, takže se provozovatel loterie nemá jak dozvědět, že zrovna ty sázíš nebo jsi vyhrál',
          'Snímek pořízený pro rozpoznání textu žije jen v privátní cache, maže se i při chybě a do galerie se nedostane',
          'Číslo klubové karty, které je v čárovém kódu čitelné, se rovnou zahazuje — neukládá se ani nezobrazuje',
        ],
      },
    ],
  },
];
