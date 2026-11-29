import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dnesniDatum, formatujDatum } from '../src/app/data/format.js';
import { stavVysledku } from '../src/app/data/stavVysledku.js';

/**
 * Telefon na cestách (review 1.2.1, bod 17): kalendářní datum tiketu zůstane stejné jako
 * v Praze a co už se vylosovalo, se počítá podle pražského času.
 */
describe.each(['Europe/Prague', 'America/New_York', 'Pacific/Auckland'])('v zóně %s', (zona) => {
  let puvodni: string | undefined;
  beforeAll(() => { puvodni = process.env['TZ']; process.env['TZ'] = zona; });
  afterAll(() => { if (puvodni === undefined) delete process.env['TZ']; else process.env['TZ'] = puvodni; });

  it('datum tiketu se zobrazí stejně', () => {
    expect(formatujDatum('2026-09-08')).toBe('8. 9. 2026');
    expect(formatujDatum('2026-01-01')).toBe('1. 1. 2026');
  });

  it('dnešek je dnešek v Praze', () => {
    // 23:30 UTC 8. 9. je v Praze 9. 9. 1:30; v New Yorku by byl ještě 8. 9.
    expect(dnesniDatum(new Date('2026-09-08T23:30:00Z'))).toBe('2026-09-09');
    expect(dnesniDatum(new Date('2026-09-08T12:00:00Z'))).toBe('2026-09-08');
  });

  it('úterní losování se počítá od 19 hodin pražského času', () => {
    const tahy = [{ hra: 'euromiliony', datum: '2026-10-10' }] as const; // sobota, další je úterý
    // 13. 10. 2026 v 18:30 v Praze (16:30 UTC): ještě se nelosovalo; ve 21:30 (19:30 UTC) už ano.
    expect(stavVysledku(tahy, new Date('2026-10-13T16:30:00Z'))[0]?.chybi).toEqual([]);
    expect(stavVysledku(tahy, new Date('2026-10-13T19:30:00Z'))[0]?.chybi).toEqual(['2026-10-13']);
  });
});
