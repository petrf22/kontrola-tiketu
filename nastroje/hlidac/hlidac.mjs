#!/usr/bin/env node
// Hlídač backendu: dorazily výsledky každého losování včas, celé a bez děr?
//
// Pouští ho GitHub Actions (.github/workflows/hlidac.yml) každé tři hodiny. Když najde
// problém, skončí s kódem 1 — a GitHub o neúspěšném plánovaném běhu pošle e-mail. Tak se
// provozovatel dozví, že backend přestal zpracovávat listiny, dřív než uživatel u přepážky.
//
// Hlídá výstup, ne proces: zastavený cron, spadlý hosting, změněná listina, kterou parser
// čte jako prázdnou, i chyba v rozvrhu backendu vypadají stejně — losování, které už mělo
// mít výsledky, je nemá. Dny losování má proto hlídač vlastní, ne převzaté z backendu.
//
// Stahuje totéž co aplikace (GET bez parametrů, manifest a balíky), nic o uživatelích nenese.
//
//   node nastroje/hlidac/hlidac.mjs [--ted 2026-11-28T10:00:00+01:00]
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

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

/** Díry se hledají v balících, které sahají aspoň sem (dní zpátky) — pokryje okno backendu. */
const BALIKY_DNU_ZPET = 70;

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

/** Poslední losování hry, kterému už uplynula lhůta. */
export function posledniSplatne(hra, ted) {
  const { datum: dnes, hodina } = prazskyCas(ted);
  for (let zpet = 0; zpet < 14; zpet++) {
    const datum = posunDatum(dnes, -zpet);
    const druhyDen = posunDatum(datum, 1);
    const uplynula = dnes > druhyDen || (dnes === druhyDen && hodina >= LHUTA_HODIN);
    if (uplynula && DNY_LOSOVANI[hra].includes(denVTydnu(datum))) return datum;
  }
  throw new Error(`Hra ${hra} nemá v posledních 14 dnech žádné losování.`);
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

/** Balíky, ve kterých se hledají díry: ty, které sahají do posledních ~10 týdnů. */
export function balikyKKontrole(manifest, ted) {
  const od = posunDatum(prazskyCas(ted).datum, -BALIKY_DNU_ZPET);
  return manifest.baliky.filter((b) => typeof b.do === 'string' && b.do >= od);
}

/**
 * Najde problémy. Čistá funkce: manifest, texty balíků podle jména souboru a čas.
 *
 * @param {object} manifest přečtený manifest
 * @param {Map<string, string>} baliky soubor → text balíku (jen ty z `balikyKKontrole`)
 * @param {Date} ted
 * @returns {string[]} věty o problémech; prázdné pole = v pořádku
 */
export function zkontroluj(manifest, baliky, ted) {
  const problemy = [];

  for (const hra of Object.keys(DNY_LOSOVANI)) {
    const ocekavane = posledniSplatne(hra, ted);
    const stav = manifest.kontrola[hra];
    if (!jeObjekt(stav) || typeof stav.posledniTah !== 'string') {
      problemy.push(`${hra}: manifest o hře nic neříká.`);
    } else if (stav.posledniTah < ocekavane) {
      problemy.push(`${hra}: chybí losování ${ocekavane}, poslední tah na serveru je ${stav.posledniTah}.`);
    } else if (stav.posledniTah === ocekavane && stav.uplny !== true) {
      problemy.push(`${hra}: losování ${ocekavane} pořád nemá tabulku výher.`);
    }
  }

  for (const polozka of balikyKKontrole(manifest, ted)) {
    const text = baliky.get(polozka.soubor);
    if (text === undefined) {
      problemy.push(`${polozka.soubor}: balík se nepodařilo stáhnout.`);
      continue;
    }
    const hash = `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`;
    if (hash !== polozka.hash) {
      problemy.push(`${polozka.soubor}: hash nesedí s manifestem — aplikace balík odmítne.`);
      continue;
    }
    let balik;
    try {
      balik = JSON.parse(text);
    } catch {
      problemy.push(`${polozka.soubor}: balík není platný JSON.`);
      continue;
    }
    const diry = Array.isArray(balik.chybejiciTahy) ? balik.chybejiciTahy : [];
    if (diry.length > 0) {
      const vycet = diry.map((d) => `${d.hra} ${d.datum}`).join(', ');
      problemy.push(`${polozka.soubor}: chybí tahy uprostřed (${vycet}) — listinu stáhnout znovu, nebo zapsat do bez-losovani.json.`);
    }
  }

  return problemy;
}

async function stahni(soubor) {
  const url = new URL(soubor, ZAKLADNI_URL);
  let posledniChyba;
  // Druhý pokus po půl minutě, ať e-mail nepřijde kvůli jednomu zaškobrtnutí sítě.
  for (let pokus = 0; pokus < 2; pokus++) {
    if (pokus > 0) await new Promise((r) => setTimeout(r, 30_000));
    try {
      const odpoved = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      if (!odpoved.ok) throw new Error(`HTTP ${odpoved.status}`);
      return await odpoved.text();
    } catch (chyba) {
      posledniChyba = chyba;
    }
  }
  throw new Error(`${url}: ${posledniChyba instanceof Error ? posledniChyba.message : posledniChyba}`);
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
  const ohlas = (problemy) => {
    const predpona = process.env.GITHUB_ACTIONS ? '::error::' : '';
    for (const p of problemy) console.log(`${predpona}${p}`);
    process.exitCode = 1;
  };

  let text;
  try {
    text = await stahni('manifest.json');
  } catch (chyba) {
    return ohlas([`Manifest se nepodařilo stáhnout: ${chyba.message}`]);
  }
  const { manifest, problem } = prectiManifest(text);
  if (problem) return ohlas([problem]);

  const baliky = new Map();
  for (const polozka of balikyKKontrole(manifest, ted)) {
    try {
      baliky.set(polozka.soubor, await stahni(polozka.soubor));
    } catch (chyba) {
      console.log(`Balík ${polozka.soubor}: ${chyba.message}`);
    }
  }

  const problemy = zkontroluj(manifest, baliky, ted);
  if (problemy.length > 0) return ohlas(problemy);

  const hry = Object.keys(DNY_LOSOVANI)
    .map((hra) => `${hra} ${manifest.kontrola[hra].posledniTah}`)
    .join(', ');
  console.log(`V pořádku (${prazskyCas(ted).datum}): ${hry}; balíky ${[...baliky.keys()].join(', ')} bez děr.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await hlavni();
}
