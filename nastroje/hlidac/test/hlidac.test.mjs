import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DNY_LOSOVANI,
  jeUplny,
  kodProblemu,
  nactiBezLosovani,
  nactiMimoradna,
  posledniSplatne,
  prectiManifest,
  prazskyCas,
  rozeberChybu,
  splatnaLosovani,
  zkontroluj,
} from '../hlidac.mjs';

// 28. 11. 2026 je sobota. Lhůta je následující den ve 23:00 pražského času.
const SOBOTA_RANO = new Date('2026-11-28T10:00:00+01:00');
const SOBOTA_POZDE = new Date('2026-11-28T23:30:00+01:00');

const hash = (text) => `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`;

/** Tah jen se strukturou, kterou hlídač čte — částky ani čísla ho nezajímají. */
function tah(hra, datum, uplny = true) {
  const poradi = uplny ? [{ klic: 'I' }] : [];
  return hra === 'sportka'
    ? { hra, datum, tahy: [{ poradi }, { poradi }], sance: { poradi } }
    : { hra, datum, poradi };
}

/** Balík se všemi splatnými tahy k `ted` a manifest, který na něj sedí. */
function sestav(ted, { bez = [], neuplne = [], navic = [], balik = {}, kontrola = {} } = {}) {
  const tahy = Object.keys(DNY_LOSOVANI).flatMap((hra) =>
    splatnaLosovani(hra, ted)
      .filter((d) => !bez.includes(`${hra} ${d}`))
      .map((d) => tah(hra, d, !neuplne.includes(`${hra} ${d}`))),
  );
  const text = JSON.stringify({ verzeFormatu: 2, tahy: [...tahy, ...navic], ...balik });
  const posledni = (hra) => [...tahy, ...navic].filter((t) => t.hra === hra).map((t) => t.datum).sort().at(-1);
  const manifest = {
    verzeManifestu: 1,
    kontrola: Object.fromEntries(Object.keys(DNY_LOSOVANI).map((hra) => [hra, { posledniTah: posledni(hra), uplny: true }])),
    baliky: [
      { soubor: '2025.json', hash: 'sha256:stary', od: '2025-01-02', do: '2025-12-30', tahu: 300 },
      { soubor: '2026.json', hash: hash(text), od: '2026-01-02', do: posledni('euromiliony'), tahu: tahy.length },
    ],
  };
  Object.assign(manifest.kontrola, kontrola);
  return { manifest, baliky: new Map([['2026.json', text]]) };
}

describe('splatná losování', () => {
  it('v sobotu ráno čeká na úterý a středu, páteční losování má lhůtu až v sobotu večer', () => {
    assert.equal(posledniSplatne('eurojackpot', SOBOTA_RANO), '2026-11-24');
    assert.equal(posledniSplatne('sportka', SOBOTA_RANO), '2026-11-25');
    assert.equal(posledniSplatne('euromiliony', SOBOTA_RANO), '2026-11-24');
  });

  it('po 23. hodině druhého dne už je páteční losování splatné', () => {
    assert.equal(posledniSplatne('eurojackpot', SOBOTA_POZDE), '2026-11-27');
    assert.equal(posledniSplatne('sportka', SOBOTA_POZDE), '2026-11-27');
  });

  it('lhůta se počítá v pražském čase i po přechodu na zimní čas', () => {
    // 25. 10. 2026 (neděle) končí letní čas. 26. 10. 22:30 UTC je 23:30 v Praze.
    assert.equal(posledniSplatne('sportka', new Date('2026-10-26T22:30:00Z')), '2026-10-25');
    assert.equal(posledniSplatne('sportka', new Date('2026-10-26T21:30:00Z')), '2026-10-23');
    // V létě je 21:00 UTC už 23:00 v Praze.
    assert.equal(posledniSplatne('sportka', new Date('2026-07-02T21:00:00Z')), '2026-07-01');
  });

  it('pražské datum se nepřehoupne podle UTC', () => {
    assert.deepEqual(prazskyCas(new Date('2026-11-28T23:30:00Z')), { datum: '2026-11-29', hodina: 0 });
  });

  it('ověřené zrušené losování nevyžaduje', () => {
    const bez = new Set(['eurojackpot|2026-11-27']);
    assert.equal(posledniSplatne('eurojackpot', SOBOTA_POZDE, bez), '2026-11-24');
    assert.ok(!splatnaLosovani('eurojackpot', SOBOTA_POZDE, bez).includes('2026-11-27'));
  });

  it('zrušená losování z backendu jdou přečíst', () => {
    assert.ok(nactiBezLosovani() instanceof Set);
  });
});

describe('mimořádná losování', () => {
  // Čtvrtek 26. 11. 2026 není den Sportky.
  const mimoradna = new Set(['sportka|2026-11-26']);

  it('jsou splatná jako pravidelná', () => {
    assert.equal(posledniSplatne('sportka', SOBOTA_RANO, new Set(), mimoradna), '2026-11-26');
    assert.equal(posledniSplatne('sportka', SOBOTA_RANO), '2026-11-25');
  });

  it('chybějící se ohlásí, stažené je v pořádku', () => {
    const chybi = sestav(SOBOTA_RANO);
    const problemy = zkontroluj(chybi.manifest, chybi.baliky, SOBOTA_RANO, new Set(), mimoradna);
    assert.ok(problemy.some((p) => p.includes('sportka: chybí losování 2026-11-26')));
    const je = sestav(SOBOTA_RANO, { navic: [tah('sportka', '2026-11-26')] });
    assert.deepEqual(zkontroluj(je.manifest, je.baliky, SOBOTA_RANO, new Set(), mimoradna), []);
  });

  it('seznam z backendu jde přečíst', () => {
    assert.ok(nactiMimoradna().has('sportka|2026-12-24'));
  });
});

describe('zkontroluj', () => {
  it('čerstvé a úplné výsledky bez děr jsou v pořádku', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO);
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), []);
  });

  it('novější tah, než je splatný, nevadí, i když ještě nemá tabulku', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO, {
      navic: [tah('eurojackpot', '2026-11-27', false)],
      kontrola: { eurojackpot: { posledniTah: '2026-11-27', uplny: false } },
    });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), []);
  });

  it('zpožděnou hru ohlásí', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO, {
      bez: ['sportka 2026-11-25'],
      kontrola: { sportka: { posledniTah: '2026-11-22', uplny: true } },
    });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), [
      'sportka: chybí losování 2026-11-25, poslední tah na serveru je 2026-11-22.',
      'sportka: losování 2026-11-25 ve zveřejněných balících chybí.',
    ]);
  });

  it('starší splatný tah bez tabulky ohlásí, i když manifest hlásí novější úplný', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO, { neuplne: ['eurojackpot 2026-11-20'] });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), [
      'eurojackpot: losování 2026-11-20 nemá ve zveřejněných balících tabulku výher.',
    ]);
  });

  it('chybějící tabulku výher u nejnovějšího tahu ohlásí podle manifestu i balíku', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO, {
      neuplne: ['euromiliony 2026-11-24'],
      kontrola: { euromiliony: { posledniTah: '2026-11-24', uplny: false } },
    });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), [
      'euromiliony: losování 2026-11-24 pořád nemá tabulku výher.',
      'euromiliony: losování 2026-11-24 nemá ve zveřejněných balících tabulku výher.',
    ]);
  });

  it('zastavený backend ohlásí u všech her', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO);
    const zaTyden = new Date('2026-12-05T10:00:00+01:00');
    const problemy = zkontroluj(manifest, baliky, zaTyden);
    for (const hra of Object.keys(DNY_LOSOVANI)) assert.ok(problemy.some((p) => p.startsWith(`${hra}: chybí losování`)), hra);
  });

  it('ověřené zrušené losování nehlásí, ani když tah chybí', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO, { bez: ['eurojackpot 2026-11-20'] });
    assert.equal(zkontroluj(manifest, baliky, SOBOTA_RANO).length, 1);
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO, new Set(['eurojackpot|2026-11-20'])), []);
  });

  it('díru v balíku ohlásí', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO, { balik: { chybejiciTahy: [{ hra: 'eurojackpot', datum: '2026-11-17' }] } });
    const [problem, ...dalsi] = zkontroluj(manifest, baliky, SOBOTA_RANO);
    assert.match(problem, /^2026\.json: chybí tahy uprostřed \(eurojackpot 2026-11-17\)/);
    assert.deepEqual(dalsi, []);
  });

  it('špatný hash a nestažený balík ohlásí, starý rok nekontroluje', () => {
    const { manifest } = sestav(SOBOTA_RANO);
    assert.deepEqual(zkontroluj(manifest, new Map([['2026.json', 'jiný obsah']]), SOBOTA_RANO), [
      '2026.json: hash nesedí s manifestem — aplikace balík odmítne.',
    ]);
    assert.deepEqual(zkontroluj(manifest, new Map(), SOBOTA_RANO), ['2026.json: balík se nepodařilo stáhnout.']);
  });

  it('manifest bez nedávných balíků neprojde', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO);
    manifest.baliky = [];
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), [
      'Manifest neuvádí žádný balík s tahy z posledních týdnů.',
      'Manifest neuvádí balík 2026.json, ačkoli losování 2026-11-25 už je splatné.',
    ]);
  });

  it('neplatné jméno balíku ohlásí a nestahuje ho', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO);
    manifest.baliky[1].soubor = 'https://jinde.example/2026.json';
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), [
      // Letošní balík pod platným jménem tak v manifestu chybí.
      'Manifest neuvádí balík 2026.json, ačkoli losování 2026-11-25 už je splatné.',
      'Manifest uvádí neplatné jméno balíku "https://jinde.example/2026.json" — aplikace ho odmítne.',
    ]);
  });

  it('balík ve formátu, který aplikace neumí, ohlásí', () => {
    for (const verze of [1, 4, undefined]) {
      const { manifest, baliky } = sestav(SOBOTA_RANO, { balik: { verzeFormatu: verze } });
      assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), [
        `2026.json: formát ${String(verze)} aplikace neumí (umí 2 a 3) — balík odmítne.`,
      ]);
    }
    const { manifest, baliky } = sestav(SOBOTA_RANO, { balik: { verzeFormatu: 3 } });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), []);
  });

  it('balík bez seznamu tahů ohlásí', () => {
    const { manifest, baliky } = sestav(SOBOTA_RANO, { balik: { tahy: 'žádné' } });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), ['2026.json: balík nemá seznam tahů — aplikace ho odmítne.']);
  });

  it('chybějící aktuální ročník ohlásí, i když loňský balík je v pořádku', () => {
    // 3. 1. 2027 večer: páteční Eurojackpot 1. 1. 2027 je splatný, balík 2027.json chybí.
    const ted = new Date('2027-01-03T23:30:00+01:00');
    const { manifest, baliky } = sestav(ted);
    manifest.baliky = manifest.baliky.filter((b) => b.soubor !== '2027.json');
    assert.ok(zkontroluj(manifest, baliky, ted).some((p) => /^Manifest neuvádí balík 2027\.json, ačkoli losování 2027-01-0\d už je splatné\.$/.test(p)));
  });

  it('v lednu kontroluje i loňský balík, předloňský ne', () => {
    const ted = new Date('2027-01-09T10:00:00+01:00');
    const { manifest } = sestav(ted);
    manifest.baliky = [
      { soubor: '2025.json', hash: 'sha256:a', od: '2025-01-03', do: '2025-12-30' },
      { soubor: '2026.json', hash: 'sha256:b', od: '2026-01-02', do: '2026-12-30' },
      { soubor: '2027.json', hash: 'sha256:c', od: '2027-01-02', do: '2027-01-08' },
    ];
    assert.deepEqual(zkontroluj(manifest, new Map(), ted), [
      '2026.json: balík se nepodařilo stáhnout.',
      '2027.json: balík se nepodařilo stáhnout.',
    ]);
  });
});

describe('jeUplny', () => {
  it('Sportka potřebuje oba tahy i Šanci', () => {
    assert.equal(jeUplny(tah('sportka', '2026-11-25')), true);
    assert.equal(jeUplny({ ...tah('sportka', '2026-11-25'), sance: null }), false);
    assert.equal(jeUplny(tah('eurojackpot', '2026-11-24', false)), false);
  });
});

describe('prectiManifest', () => {
  it('nesmysl ohlásí jako problém', () => {
    assert.ok(prectiManifest('<html>').problem);
    assert.ok(prectiManifest('{"baliky": []}').problem);
    assert.ok(prectiManifest('{"baliky": [], "kontrola": {}}').manifest);
  });
});

describe('nedostupný server', () => {
  const fetchFailed = (cause) => new TypeError('fetch failed', { cause });

  it('nenavázané spojení je nedostupnost a hláška nese skutečnou příčinu', () => {
    const cause = Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' });
    assert.deepEqual(rozeberChybu(fetchFailed(cause)), {
      popis: 'fetch failed (UND_ERR_CONNECT_TIMEOUT: Connect Timeout Error)',
      nedostupny: true,
    });
  });

  it('vypršení celkového limitu je nedostupnost', () => {
    assert.equal(rozeberChybu(new DOMException('timeout', 'TimeoutError')).nedostupny, true);
  });

  it('chyba HTTP, přesměrování ani vadný certifikát nedostupnost nejsou', () => {
    const certifikat = Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' });
    assert.deepEqual(rozeberChybu(new Error('HTTP 500')), { popis: 'HTTP 500', nedostupny: false });
    assert.equal(rozeberChybu(fetchFailed(new Error('unexpected redirect'))).nedostupny, false);
    assert.equal(rozeberChybu(fetchFailed(certifikat)).nedostupny, false);
  });

  it('kód 3 platí jen bez jiného problému', () => {
    const nestazeny = '2026.json: balík se nepodařilo stáhnout.';
    assert.equal(kodProblemu([nestazeny], ['2026.json']), 3);
    assert.equal(kodProblemu([nestazeny], []), 1);
    assert.equal(kodProblemu([nestazeny, 'sportka: manifest o hře nic neříká.'], ['2026.json']), 1);
  });
});
