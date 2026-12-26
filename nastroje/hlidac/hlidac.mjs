#!/usr/bin/env node
// Hlídač backendu: dorazily výsledky každého losování včas, celé a bez děr?
//
// Pouští ho GitHub Actions (.github/workflows/hlidac.yml) každé tři hodiny. Když najde
// problém, skončí nenulovým kódem — a GitHub o neúspěšném plánovaném běhu pošle e-mail. Tak se
// provozovatel dozví, že backend přestal zpracovávat listiny, dřív než uživatel u přepážky.
//
// Hlídá výstup, ne proces: zastavený cron, spadlý hosting, změněná listina, kterou parser
// čte jako prázdnou, i chyba v rozvrhu backendu vypadají stejně — losování, které už mělo
// mít výsledky, je nemá. Dny losování má proto hlídač vlastní, ne převzaté z backendu.
//
// Stahuje totéž co aplikace (GET bez parametrů, manifest a balíky), nic o uživatelích nenese.
// Z backendu čte jediný soubor: ověřená zrušená losování (`backend/config/bez-losovani.json`).
//
//   node nastroje/hlidac/hlidac.mjs [--ted 2026-11-28T10:00:00+01:00]
//
// Návratové kódy: 0 v pořádku, 1 problém s výsledky nebo chybná odpověď serveru,
// 3 se serverem se nepodařilo spojit — to může být i síť runneru, workflow proto zkusí jiný.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BEZ_LOSOVANI = new URL('../../backend/config/bez-losovani.json', import.meta.url);
const MIMORADNA = new URL('../../backend/config/mimoradna-losovani.json', import.meta.url);

export const ZAKLADNI_URL = process.env.HLIDAC_URL ?? 'https://kontrolatiketu.petrf22.cz/v1/';
const USER_AGENT = 'kontrola-tiketu-hlidac';

/** Dny losování podle hry — vlastní kopie, aby hlídač nezávisel na rozvrhu backendu. */
export const DNY_LOSOVANI = {
  eurojackpot: ['ut', 'pa'],
  sportka: ['st', 'pa', 'ne'],
  euromiliony: ['ut', 'so'],
};

/**
 * Do kdy musí být losování zpracované i s tabulkou výher: následující den v tolik hodin
 * pražského času. Backend se ptá v okně po losování a pak jednou denně dopoledne, takže
 * normálně má výsledky do půlnoci; lhůta dává rezervu na zpoždění tabulky u Allwynu.
 */
export const LHUTA_HODIN = 23;

/** Kolik dní zpátky se ověřuje, že každé splatné losování v balících je a má tabulku výher. */
const KONTROLA_DNU_ZPET = 70;

/** Jméno balíku, jak ho smí poslat manifest — stejné pravidlo jako v aplikaci. */
const JMENO_BALIKU = /^[a-z0-9-]+\.json$/;

const DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'];

function posunDatum(datum, dni) {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dni);
  return d.toISOString().slice(0, 10);
}

function denVTydnu(datum) {
  return DNY[new Date(`${datum}T12:00:00Z`).getUTCDay()];
}

/** Datum a hodina v Praze — lhůta se počítá v místním čase, i přes přechod na letní čas. */
export function prazskyCas(ted) {
  const casti = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Prague',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(ted)
      .map((c) => [c.type, c.value]),
  );
  return { datum: `${casti.year}-${casti.month}-${casti.day}`, hodina: Number(casti.hour) };
}

/**
 * Ověřená zrušená losování jako množina `hra|datum`. Backend je nebere jako díry; hlídač je
 * nesmí vyžadovat, jinak by po zápisu do souboru hlásil poplach dál.
 */
export function nactiBezLosovani(cesta = BEZ_LOSOVANI) {
  return nactiLosovani(cesta, 'bezLosovani');
}

/** Losování mimo pravidelné dny (Štědrý den, Silvestr) jako množina `hra|datum`. */
export function nactiMimoradna(cesta = MIMORADNA) {
  return nactiLosovani(cesta, 'mimoradnaLosovani');
}

function nactiLosovani(cesta, klic) {
  const obsah = JSON.parse(readFileSync(cesta, 'utf8'));
  if (!Array.isArray(obsah[klic])) throw new Error(`${cesta}: chybí pole „${klic}“.`);
  return new Set(obsah[klic].map((z) => `${z.hra}|${z.datum}`));
}

/** Losování hry za posledních `dni` dní, kterým už uplynula lhůta, od nejnovějšího. */
export function splatnaLosovani(hra, ted, bezLosovani = new Set(), dni = KONTROLA_DNU_ZPET, mimoradna = new Set()) {
  const { datum: dnes, hodina } = prazskyCas(ted);
  const vysledek = [];
  for (let zpet = 0; zpet < dni; zpet++) {
    const datum = posunDatum(dnes, -zpet);
    const druhyDen = posunDatum(datum, 1);
    const uplynula = dnes > druhyDen || (dnes === druhyDen && hodina >= LHUTA_HODIN);
    const losuje = DNY_LOSOVANI[hra].includes(denVTydnu(datum)) || mimoradna.has(`${hra}|${datum}`);
    if (uplynula && losuje && !bezLosovani.has(`${hra}|${datum}`)) {
      vysledek.push(datum);
    }
  }
  return vysledek;
}

/** Poslední losování hry, kterému už uplynula lhůta. */
export function posledniSplatne(hra, ted, bezLosovani = new Set(), mimoradna = new Set()) {
  const datum = splatnaLosovani(hra, ted, bezLosovani, 14, mimoradna)[0];
  if (datum === undefined) throw new Error(`Hra ${hra} nemá v posledních 14 dnech žádné losování.`);
  return datum;
}

/**
 * Má tah tabulku výher? Vlastní kopie pravidla z backendu (`Uplnost.php`) — hlídač ho
 * ověřuje nezávisle, ze zveřejněných dat.
 */
export function jeUplny(tah) {
  if (tah.hra === 'sportka') {
    return tah.tahy?.[0]?.poradi?.length > 0 && tah.tahy?.[1]?.poradi?.length > 0 && tah.sance?.poradi?.length > 0;
  }
  return Array.isArray(tah.poradi) && tah.poradi.length > 0;
}

function jeObjekt(h) {
  return typeof h === 'object' && h !== null && !Array.isArray(h);
}

/** Přečte manifest; vrací `{ manifest }`, nebo `{ problem }`. */
export function prectiManifest(text) {
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    return { problem: 'Manifest není platný JSON.' };
  }
  if (!jeObjekt(manifest) || !Array.isArray(manifest.baliky) || !jeObjekt(manifest.kontrola)) {
    return { problem: 'Manifest nemá „baliky“ nebo „kontrola“.' };
  }
  return { manifest };
}

/**
 * Verze formátu balíku, které přijme aktuální aplikace (`NEJSTARSI_VERZE_FORMATU` až
 * `VERZE_FORMATU` v `mobil/knihovny/jadro/src/model.ts`). Nástroje do aplikace nesahají,
 * proto opsané; balík v jiné verzi aplikace odmítne a uživatel výsledky nedostane.
 */
export const FORMATY_APLIKACE = [2, 3];

/** Balíky, které sahají do kontrolovaného období (posledních ~10 týdnů). */
export function balikyKKontrole(manifest, ted) {
  const od = posunDatum(prazskyCas(ted).datum, -KONTROLA_DNU_ZPET);
  return manifest.baliky.filter((b) => typeof b.do === 'string' && b.do >= od);
}

/** Jméno balíku, které aplikace přijme. Jiné by mohlo vést na cizí adresu. */
export function platneJmeno(soubor) {
  return typeof soubor === 'string' && JMENO_BALIKU.test(soubor);
}

/** Návratový kód, když se se serverem nepodařilo spojit. */
export const KOD_NEDOSTUPNY = 3;

const nestazenyBalik = (soubor) => `${soubor}: balík se nepodařilo stáhnout.`;

/** Kód 3 jen tehdy, když jsou všechny problémy balíky, ke kterým se nešlo připojit; jinak 1. */
export function kodProblemu(problemy, nedostupne) {
  const zeSite = new Set(nedostupne.map(nestazenyBalik));
  return problemy.every((p) => zeSite.has(p)) ? KOD_NEDOSTUPNY : 1;
}

/**
 * Najde problémy. Čistá funkce: manifest, texty balíků podle jména souboru a čas.
 *
 * @param {object} manifest přečtený manifest
 * @param {Map<string, string>} baliky soubor → text balíku (jen ty z `balikyKKontrole`)
 * @param {Date} ted
 * @param {Set<string>} bezLosovani ověřená zrušená losování `hra|datum`
 * @param {Set<string>} mimoradna losování mimo pravidelné dny `hra|datum`
 * @returns {string[]} věty o problémech; prázdné pole = v pořádku
 */
export function zkontroluj(manifest, baliky, ted, bezLosovani = new Set(), mimoradna = new Set()) {
  const problemy = [];

  for (const hra of Object.keys(DNY_LOSOVANI)) {
    const ocekavane = posledniSplatne(hra, ted, bezLosovani, mimoradna);
    const stav = manifest.kontrola[hra];
    if (!jeObjekt(stav) || typeof stav.posledniTah !== 'string') {
      problemy.push(`${hra}: manifest o hře nic neříká.`);
    } else if (stav.posledniTah < ocekavane) {
      problemy.push(`${hra}: chybí losování ${ocekavane}, poslední tah na serveru je ${stav.posledniTah}.`);
    } else if (stav.posledniTah === ocekavane && stav.uplny !== true) {
      problemy.push(`${hra}: losování ${ocekavane} pořád nemá tabulku výher.`);
    }
  }

  const kKontrole = balikyKKontrole(manifest, ted);
  if (kKontrole.length === 0) {
    problemy.push('Manifest neuvádí žádný balík s tahy z posledních týdnů.');
  }
  // Každý rok, ve kterém je splatné losování, musí mít svůj balík — 2. ledna jinak projde
  // manifest jen s loňským (review 1.2.1, bod 12).
  const soubory = new Set(manifest.baliky.map((b) => b.soubor));
  const rokySplatnych = new Map();
  for (const hra of Object.keys(DNY_LOSOVANI)) {
    for (const datum of splatnaLosovani(hra, ted, bezLosovani, KONTROLA_DNU_ZPET, mimoradna)) {
      const rok = datum.slice(0, 4);
      if (!rokySplatnych.has(rok) || datum > rokySplatnych.get(rok)) rokySplatnych.set(rok, datum);
    }
  }
  for (const [rok, datum] of [...rokySplatnych].sort()) {
    if (!soubory.has(`${rok}.json`)) problemy.push(`Manifest neuvádí balík ${rok}.json, ačkoli losování ${datum} už je splatné.`);
  }
  const tahy = new Map();
  let balikyVPoradku = true;
  for (const polozka of kKontrole) {
    if (!platneJmeno(polozka.soubor)) {
      problemy.push(`Manifest uvádí neplatné jméno balíku ${JSON.stringify(polozka.soubor)} — aplikace ho odmítne.`);
      balikyVPoradku = false;
      continue;
    }
    const text = baliky.get(polozka.soubor);
    if (text === undefined) {
      problemy.push(nestazenyBalik(polozka.soubor));
      balikyVPoradku = false;
      continue;
    }
    const hash = `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`;
    if (hash !== polozka.hash) {
      problemy.push(`${polozka.soubor}: hash nesedí s manifestem — aplikace balík odmítne.`);
      balikyVPoradku = false;
      continue;
    }
    let balik;
    try {
      balik = JSON.parse(text);
    } catch {
      problemy.push(`${polozka.soubor}: balík není platný JSON.`);
      balikyVPoradku = false;
      continue;
    }
    if (!jeObjekt(balik) || !FORMATY_APLIKACE.includes(balik.verzeFormatu)) {
      problemy.push(`${polozka.soubor}: formát ${jeObjekt(balik) ? String(balik.verzeFormatu) : 'bez verze'} aplikace neumí (umí ${FORMATY_APLIKACE.join(' a ')}) — balík odmítne.`);
      balikyVPoradku = false;
      continue;
    }
    if (!Array.isArray(balik.tahy)) {
      problemy.push(`${polozka.soubor}: balík nemá seznam tahů — aplikace ho odmítne.`);
      balikyVPoradku = false;
      continue;
    }
    for (const tah of balik.tahy) tahy.set(`${tah.hra}|${tah.datum}`, tah);
    const diry = Array.isArray(balik.chybejiciTahy) ? balik.chybejiciTahy : [];
    if (diry.length > 0) {
      const vycet = diry.map((d) => `${d.hra} ${d.datum}`).join(', ');
      problemy.push(`${polozka.soubor}: chybí tahy uprostřed (${vycet}) — listinu stáhnout znovu, nebo zapsat do bez-losovani.json.`);
    }
  }

  // Každé splatné losování musí být ve zveřejněných balících i s tabulkou výher. Manifest
  // říká jen to nejnovější, starší tah bez tabulky by jinak prošel. Když některý balík
  // chybí nebo nesedí, už je to ohlášené a po jednotlivých datech by to jen šumělo.
  if (balikyVPoradku && kKontrole.length > 0) {
    for (const hra of Object.keys(DNY_LOSOVANI)) {
      for (const datum of splatnaLosovani(hra, ted, bezLosovani, KONTROLA_DNU_ZPET, mimoradna).reverse()) {
        const tah = tahy.get(`${hra}|${datum}`);
        if (tah === undefined) problemy.push(`${hra}: losování ${datum} ve zveřejněných balících chybí.`);
        else if (!jeUplny(tah)) problemy.push(`${hra}: losování ${datum} nemá ve zveřejněných balících tabulku výher.`);
      }
    }
  }

  return problemy;
}

/** Kódy chyb, při kterých spojení nevzniklo nebo se přerušilo. */
const KODY_SPOJENI = new Set([
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

/**
 * Popis chyby stahování a to, zda jde o nedostupnost. `fetch` hlásí jen „fetch failed“,
 * skutečný důvod je v `cause`. Chyba HTTP, přesměrování ani vadný certifikát nedostupnost
 * nejsou: server odpověděl a z jiného runneru by to dopadlo stejně.
 *
 * @returns {{ popis: string, nedostupny: boolean }}
 */
export function rozeberChybu(chyba) {
  if (!(chyba instanceof Error)) return { popis: String(chyba), nedostupny: false };
  const kod = chyba.cause?.code;
  const duvod = [kod, chyba.cause?.message].filter(Boolean).join(': ');
  return {
    popis: duvod ? `${chyba.message} (${duvod})` : chyba.message,
    nedostupny: chyba.name === 'TimeoutError' || KODY_SPOJENI.has(kod),
  };
}

/** Chyba stahování; `nedostupny` říká, že se se serverem nepodařilo spojit. */
class ChybaStahovani extends Error {
  constructor(url, chyba) {
    const { popis, nedostupny } = rozeberChybu(chyba);
    super(`${url}: ${popis}`);
    this.nedostupny = nedostupny;
  }
}

async function stahni(soubor) {
  const url = new URL(soubor, ZAKLADNI_URL);
  let posledniChyba;
  // Druhý pokus po půl minutě, ať e-mail nepřijde kvůli jednomu zaškobrtnutí sítě.
  for (let pokus = 0; pokus < 2; pokus++) {
    if (pokus > 0) await new Promise((r) => setTimeout(r, 30_000));
    try {
      // Přesměrování by mohlo vést mimo server výsledků.
      const odpoved = await fetch(url, {
        redirect: 'error',
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      if (!odpoved.ok) throw new Error(`HTTP ${odpoved.status}`);
      return await odpoved.text();
    } catch (chyba) {
      posledniChyba = chyba;
    }
  }
  throw new ChybaStahovani(url, posledniChyba);
}

function prectiTed(argv) {
  const i = argv.indexOf('--ted');
  if (i === -1) return new Date();
  const ted = new Date(argv[i + 1] ?? '');
  if (Number.isNaN(ted.getTime())) throw new Error('--ted potřebuje datum a čas, např. 2026-11-28T10:00:00+01:00.');
  return ted;
}

async function hlavni() {
  const ted = prectiTed(process.argv.slice(2));
  const ohlas = (problemy, kod = 1) => {
    const predpona = process.env.GITHUB_ACTIONS ? (kod === KOD_NEDOSTUPNY ? '::warning::' : '::error::') : '';
    for (const p of problemy) console.log(`${predpona}${p}`);
    process.exitCode = kod;
  };

  let text;
  try {
    text = await stahni('manifest.json');
  } catch (chyba) {
    return ohlas([`Manifest se nepodařilo stáhnout: ${chyba.message}`], chyba.nedostupny ? KOD_NEDOSTUPNY : 1);
  }
  const { manifest, problem } = prectiManifest(text);
  if (problem) return ohlas([problem]);

  const baliky = new Map();
  const nedostupne = [];
  for (const polozka of balikyKKontrole(manifest, ted)) {
    if (!platneJmeno(polozka.soubor)) continue; // zkontroluj() ho ohlásí
    try {
      baliky.set(polozka.soubor, await stahni(polozka.soubor));
    } catch (chyba) {
      console.log(`Balík ${polozka.soubor}: ${chyba.message}`);
      if (chyba.nedostupny) nedostupne.push(polozka.soubor);
    }
  }

  const problemy = zkontroluj(manifest, baliky, ted, nactiBezLosovani(), nactiMimoradna());
  if (problemy.length > 0) return ohlas(problemy, kodProblemu(problemy, nedostupne));

  const hry = Object.keys(DNY_LOSOVANI)
    .map((hra) => `${hra} ${manifest.kontrola[hra].posledniTah}`)
    .join(', ');
  console.log(`V pořádku (${prazskyCas(ted).datum}): ${hry}; balíky ${[...baliky.keys()].join(', ')} bez děr.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await hlavni();
}
