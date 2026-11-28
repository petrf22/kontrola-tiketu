import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { posledniSplatne, prectiManifest, prazskyCas, zkontroluj } from '../hlidac.mjs';

// 28. 11. 2026 je sobota. Lhůta je následující den ve 23:00 pražského času.
const SOBOTA_RANO = new Date('2026-11-28T10:00:00+01:00');
const SOBOTA_POZDE = new Date('2026-11-28T23:30:00+01:00');

const hash = (text) => `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`;

function sestav({ kontrola, balik = { tahy: [] } }) {
  const text = JSON.stringify(balik);
  const manifest = {
    verzeManifestu: 1,
    kontrola: {
      eurojackpot: { posledniTah: '2026-11-24', uplny: true },
      sportka: { posledniTah: '2026-11-25', uplny: true },
      euromiliony: { posledniTah: '2026-11-24', uplny: true },
      ...kontrola,
    },
    baliky: [
      { soubor: '2025.json', hash: 'sha256:stary', od: '2025-01-02', do: '2025-12-30', tahu: 300 },
      { soubor: '2026.json', hash: hash(text), od: '2026-01-02', do: '2026-11-25', tahu: 290 },
    ],
  };
  return { manifest, baliky: new Map([['2026.json', text]]) };
}

describe('posledniSplatne', () => {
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
});

describe('zkontroluj', () => {
  it('čerstvé výsledky bez děr jsou v pořádku', () => {
    const { manifest, baliky } = sestav({});
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), []);
  });

  it('novější tah, než je splatný, nevadí, i když ještě nemá tabulku', () => {
    const { manifest, baliky } = sestav({ kontrola: { eurojackpot: { posledniTah: '2026-11-27', uplny: false } } });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), []);
  });

  it('zpožděnou hru ohlásí', () => {
    const { manifest, baliky } = sestav({ kontrola: { sportka: { posledniTah: '2026-11-22', uplny: true } } });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), [
      'sportka: chybí losování 2026-11-25, poslední tah na serveru je 2026-11-22.',
    ]);
  });

  it('chybějící tabulku výher po lhůtě ohlásí', () => {
    const { manifest, baliky } = sestav({ kontrola: { euromiliony: { posledniTah: '2026-11-24', uplny: false } } });
    assert.deepEqual(zkontroluj(manifest, baliky, SOBOTA_RANO), ['euromiliony: losování 2026-11-24 pořád nemá tabulku výher.']);
  });

  it('zastavený backend ohlásí u všech her', () => {
    const { manifest, baliky } = sestav({});
    const zaTyden = new Date('2026-12-05T10:00:00+01:00');
    assert.equal(zkontroluj(manifest, baliky, zaTyden).length, 3);
  });

  it('díru v balíku ohlásí', () => {
    const { manifest, baliky } = sestav({ balik: { tahy: [], chybejiciTahy: [{ hra: 'eurojackpot', datum: '2026-11-17' }] } });
    const [problem, ...dalsi] = zkontroluj(manifest, baliky, SOBOTA_RANO);
    assert.match(problem, /^2026\.json: chybí tahy uprostřed \(eurojackpot 2026-11-17\)/);
    assert.deepEqual(dalsi, []);
  });

  it('špatný hash a nestažený balík ohlásí, starý rok nekontroluje', () => {
    const { manifest } = sestav({});
    assert.deepEqual(zkontroluj(manifest, new Map([['2026.json', 'jiný obsah']]), SOBOTA_RANO), [
      '2026.json: hash nesedí s manifestem — aplikace balík odmítne.',
    ]);
    assert.deepEqual(zkontroluj(manifest, new Map(), SOBOTA_RANO), ['2026.json: balík se nepodařilo stáhnout.']);
  });

  it('v lednu kontroluje i loňský balík, předloňský ne', () => {
    const { manifest } = sestav({
      kontrola: {
        eurojackpot: { posledniTah: '2027-01-08', uplny: true },
        sportka: { posledniTah: '2027-01-08', uplny: true },
        euromiliony: { posledniTah: '2027-01-05', uplny: true },
      },
    });
    const problemy = zkontroluj(manifest, new Map(), new Date('2027-01-09T10:00:00+01:00'));
    assert.deepEqual(problemy, ['2026.json: balík se nepodařilo stáhnout.']);
  });
});

describe('prectiManifest', () => {
  it('nesmysl ohlásí jako problém', () => {
    assert.ok(prectiManifest('<html>').problem);
    assert.ok(prectiManifest('{"baliky": []}').problem);
    assert.ok(prectiManifest('{"baliky": [], "kontrola": {}}').manifest);
  });
});
