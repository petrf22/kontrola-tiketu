import { describe, expect, it } from 'vitest';
import type { CenikHry, SazbyEurosance, SazbyExtra6, Tah, Tiket } from '@kontrola-tiketu/jadro';
import { UlozisteVPameti, type Uloziste } from '../src/app/data/uloziste.js';
import { EJ_2026_09_01, EJ_2026_09_08 } from '../knihovny/jadro/test/fixtures/eurojackpot.js';
import { SP_2026_09_02 } from '../knihovny/jadro/test/fixtures/sportka.js';

/**
 * Smlouva úložiště.
 *
 * Tohle musí splnit každá implementace. Zatím se dá spustit jen nad tou paměťovou —
 * šifrovaná běží na SQLCipheru přes nativní plugin a otestovat ji jde až na zařízení.
 * Až k tomu dojde, pustí se sem beze změny.
 */
function smlouvaUloziste(jmeno: string, vyrob: () => Uloziste): void {
  const tiket = (id: string, vlozeno: string): Tiket => ({
    id,
    hra: 'eurojackpot',
    sloupce: [{ hra: 'eurojackpot', cisla: [1, 2, 3, 4, 5], eurocisla: [1, 2] }],
    slosovani: { prvni: '2026-09-08', pocet: 1, dny: null },
    kodDoplnkoveHry: null,
    cenaKc: null,
    vlozeno,
  });

  const sazba: SazbyExtra6 = {
    platnostOd: '2025-09-05',
    sazkaKc: 40,
    nasobky: {
      sestecisli: 25000, peticisli: 2500, ctyrcisli: 250, trojcisli: 25,
      dvojcisli: 2.5, 'koncove-cislo': 1.5, 'sousedni-cislo': 1.5,
    },
    zdroj: 'test',
  };

  describe(`smlouva úložiště — ${jmeno}`, () => {
    it('prázdné úložiště vrací prázdné seznamy, ne chybu', async () => {
      const u = vyrob();
      expect(await u.nactiTikety()).toEqual([]);
      expect(await u.nactiTahy()).toEqual([]);
      expect(await u.nactiSazby()).toEqual([]);
    });

    it('uložený tiket se přečte beze změny', async () => {
      const u = vyrob();
      const t = tiket('a', '2026-09-01T10:00:00Z');
      await u.ulozTiket(t);
      expect(await u.nactiTikety()).toEqual([t]);
    });

    it('virtuální tiket se přečte i s rozsahem kontroly', async () => {
      const u = vyrob();
      const t: Tiket = {
        ...tiket('v', '2026-09-01T10:00:00Z'),
        kontrola: { od: '2023-09-12', do: null, cenaZaSlosovaniKc: 400 },
      };
      await u.ulozTiket(t);
      expect(await u.nactiTikety()).toEqual([t]);
    });

    it('tikety se řadí od nejnovějšího', async () => {
      const u = vyrob();
      await u.ulozTiket(tiket('stary', '2026-09-01T10:00:00Z'));
      await u.ulozTiket(tiket('novy', '2026-09-05T10:00:00Z'));
      expect((await u.nactiTikety()).map((t) => t.id)).toEqual(['novy', 'stary']);
    });

    it('druhý sken téhož tiketu ho přepíše, nezdvojí', async () => {
      // Klíčem je lokální id ze sériového čísla — právě proto se čte čárový kód.
      const u = vyrob();
      await u.ulozTiket(tiket('stejne-id', '2026-09-01T10:00:00Z'));
      await u.ulozTiket(tiket('stejne-id', '2026-09-02T10:00:00Z'));
      const tikety = await u.nactiTikety();
      expect(tikety).toHaveLength(1);
      expect(tikety[0]?.vlozeno).toBe('2026-09-02T10:00:00Z');
    });

    it('smazání odebere jen svůj tiket', async () => {
      const u = vyrob();
      await u.ulozTiket(tiket('a', '2026-09-01T10:00:00Z'));
      await u.ulozTiket(tiket('b', '2026-09-02T10:00:00Z'));
      await u.smazTiket('a');
      expect((await u.nactiTikety()).map((t) => t.id)).toEqual(['b']);
    });

    it('smazání neexistujícího tiketu není chyba', async () => {
      const u = vyrob();
      await expect(u.smazTiket('neexistuje')).resolves.toBeUndefined();
    });

    it('tahy se uloží a přečtou', async () => {
      const u = vyrob();
      const tahy: Tah[] = [EJ_2026_09_01, SP_2026_09_02, EJ_2026_09_08];
      await u.ulozTahy(tahy);
      expect(await u.nactiTahy()).toHaveLength(3);
    });

    it('další uložení tahy doplní, nepřepíše celý seznam', async () => {
      // Aplikace ukládá jen přírůstek — z importu i ze stažení.
      const u = vyrob();
      await u.ulozTahy([EJ_2026_09_01, SP_2026_09_02]);
      await u.ulozTahy([EJ_2026_09_08, EJ_2026_09_01]);
      expect((await u.nactiTahy()).map((t) => `${t.hra}|${t.datum}`).sort()).toEqual([
        'eurojackpot|2026-09-01',
        'eurojackpot|2026-09-08',
        'sportka|2026-09-02',
      ]);
    });

    it('ceník se ukládá celý, starý záznam nepřežije', async () => {
      const u = vyrob();
      expect(await u.nactiCeny()).toEqual([]);
      const stara: CenikHry = { hra: 'sportka', platnostOd: '2014-05-21', sloupecKc: 20, doplnkovaHraKc: 20, zdroj: 'test' };
      const nova: CenikHry = { ...stara, platnostOd: '2024-10-02', sloupecKc: 30, doplnkovaHraKc: 30 };
      await u.ulozCeny([stara, nova]);
      expect(await u.nactiCeny()).toEqual([stara, nova]);
      await u.ulozCeny([nova]);
      expect(await u.nactiCeny()).toEqual([nova]);
    });

    it('hashe stažených balíků se uloží a přepíšou', async () => {
      const u = vyrob();
      expect(await u.nactiHashe()).toEqual(new Map());
      await u.ulozHash('2026.json', 'sha256:a');
      await u.ulozHash('2025.json', 'sha256:b');
      await u.ulozHash('2026.json', 'sha256:c');
      expect(await u.nactiHashe()).toEqual(new Map([['2026.json', 'sha256:c'], ['2025.json', 'sha256:b']]));
    });

    it('nastavení se uloží pod klíčem a přepíše, neznámý klíč vrací null', async () => {
      const u = vyrob();
      expect(await u.nactiNastaveni('filtrSeznamu')).toBeNull();
      await u.ulozNastaveni('filtrSeznamu', { typ: 'virtualni' });
      await u.ulozNastaveni('filtrSeznamu', { typ: 'papirove', seskupit: false });
      expect(await u.nactiNastaveni('filtrSeznamu')).toEqual({ typ: 'papirove', seskupit: false });
      expect(await u.nactiNastaveni('jiny')).toBeNull();
    });

    it('uložení prázdného seznamu tahů projde', async () => {
      const u = vyrob();
      await expect(u.ulozTahy([])).resolves.toBeUndefined();
    });

    it('sazby se uloží a přečtou', async () => {
      const u = vyrob();
      await u.ulozSazby([sazba]);
      expect(await u.nactiSazby()).toEqual([sazba]);
    });

    it('sazby Eurošance se stejným datem platnosti nepřepíšou sazby Extra 6', async () => {
      const eurosance: SazbyEurosance = {
        platnostOd: sazba.platnostOd,
        sazkaKc: 30,
        vyhryKc: { peticisli: 500000, ctyrcisli: 20000, trojcisli: 2000, dvojcisli: 200, 'koncove-cislo': 50 },
        zdroj: 'test',
      };
      const u = vyrob();
      expect(await u.nactiSazbyEurosance()).toEqual([]);
      await u.ulozSazby([sazba]);
      await u.ulozSazbyEurosance([eurosance]);
      expect(await u.nactiSazby()).toEqual([sazba]);
      expect(await u.nactiSazbyEurosance()).toEqual([eurosance]);
    });

    it('zápis výsledků uloží tahy, nahradí sazby celé, nastavení i hash najednou', async () => {
      const u = vyrob();
      await u.ulozSazby([sazba, { ...sazba, platnostOd: '2026-01-01' }]);
      await u.ulozHash('2025.json', 'sha256:a');
      await u.ulozHash('2026.json', 'sha256:b');
      await u.ulozVysledky({
        tahy: [EJ_2026_09_01],
        sazbyExtra6: [sazba],
        nastaveni: [['chybejiciTahy', [{ hra: 'eurojackpot', datum: '2026-09-04' }]]],
        smazatHashe: ['2025.json'],
        hash: { soubor: '2026.json', hash: 'sha256:c' },
      });
      expect(await u.nactiTahy()).toEqual([EJ_2026_09_01]);
      // Sazba, kterou vydavatel odstranil, po zápisu nezůstane (review 1.2.1, bod 11).
      expect(await u.nactiSazby()).toEqual([sazba]);
      expect(await u.nactiNastaveni('chybejiciTahy')).toEqual([{ hra: 'eurojackpot', datum: '2026-09-04' }]);
      expect(await u.nactiHashe()).toEqual(new Map([['2026.json', 'sha256:c']]));
    });

    it('zápis bez sazeb a ceníku dosavadní nechá', async () => {
      const u = vyrob();
      await u.ulozSazby([sazba]);
      await u.ulozVysledky({ tahy: [EJ_2026_09_01] });
      expect(await u.nactiSazby()).toEqual([sazba]);
    });

    it('čtení nevrací odkaz na vnitřní stav — změna venku nic nerozbije', async () => {
      const u = vyrob();
      await u.ulozTahy([EJ_2026_09_01]);
      const prvni = await u.nactiTahy();
      prvni.length = 0;
      expect(await u.nactiTahy()).toHaveLength(1);
    });
  });
}

smlouvaUloziste('v paměti', () => new UlozisteVPameti());
