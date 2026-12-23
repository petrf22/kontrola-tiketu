import { Component, inject } from '@angular/core';
import { denVTydnu } from '@kontrola-tiketu/jadro';
import { formatujDatum, formatujKc, nazevDne, nazevHry } from '../data/format.js';
import { Stav } from '../data/stav.js';

/**
 * Výhry na nejbližší slosování každé hry — z listiny posledního staženého tahu, bez sítě.
 * Sdílí ji Přehled a Výsledky losování (ty jsou i ve webové verzi). Bez dat se nevykreslí.
 */
@Component({
  selector: 'app-nejblizsi-vyhry',
  template: `
    @if (stav.nejblizsiVyhry().length > 0) {
      <section class="nejblizsi" aria-labelledby="nadpis-nejblizsi">
        <h3 id="nadpis-nejblizsi">Na nejbližší slosování</h3>
        <ul>
          @for (s of stav.nejblizsiVyhry(); track s.hra) {
            <li [attr.data-hra]="s.hra">
              <span class="hra">{{ nazevHry(s.hra) }}</span> · <span class="datum">{{ den(s.datum) }} {{ formatujDatum(s.datum) }}</span>
              @if (s.zastarale) {
                <p class="tlumene">Částka na další slosování bude známa po stažení výsledků z {{ formatujDatum(s.datum) }}.</p>
              } @else {
                <dl>
                  @for (v of s.vyhry; track v.nazev) {
                    <div><dt>{{ v.nazev }}</dt><dd>{{ formatujKc(v.castkaKc) }}</dd></div>
                  }
                </dl>
              }
            </li>
          }
        </ul>
        <p class="poznamka">Předpokládané částky podle výherní listiny posledního slosování.</p>
      </section>
    }
  `,
  styles: `
    .nejblizsi { padding: 0.9rem; border: 1px solid var(--barva-ram); border-radius: 6px; margin-bottom: 1rem; }
    h3 { margin: 0 0 .5rem; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .75rem; }
    .hra { font-weight: 600; }
    .datum { color: var(--barva-text-tlumeny); }
    dl { margin: .25rem 0 0; }
    dl div { display: flex; justify-content: space-between; gap: 1rem; }
    dt, dd { margin: 0; }
    dd { color: var(--barva-duraz); font-weight: 600; font-variant-numeric: tabular-nums; }
    .tlumene { margin: .25rem 0 0; color: var(--barva-text-tlumeny); }
    .poznamka { margin: .75rem 0 0; font-size: 0.8rem; color: var(--barva-text-tlumeny); }
  `,
})
export class NejblizsiVyhry {
  protected readonly stav = inject(Stav);
  protected readonly nazevHry = nazevHry;
  protected readonly formatujDatum = formatujDatum;
  protected readonly formatujKc = formatujKc;
  protected den(datum: string): string {
    return nazevDne(denVTydnu(datum));
  }
}
