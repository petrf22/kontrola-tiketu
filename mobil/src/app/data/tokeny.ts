import { InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { WEB } from './rezim.js';
import { sitCapacitor, sitWeb, type Sit } from './stahovani.js';
import { UlozisteSqlite } from './uloziste-sqlite.js';
import { UlozisteVPameti, type Uloziste } from './uloziste.js';

/**
 * Na zařízení šifrovaná databáze, v prohlížeči paměť.
 *
 * V prohlížeči se schválně nepoužívá žádné trvalé úložiště. IndexedDB ani localStorage
 * nejsou šifrované a tikety do nich nepatří — vývoj v prohlížeči si vystačí s pamětí.
 */
export const ULOZISTE = new InjectionToken<Uloziste>('uloziste', {
  providedIn: 'root',
  factory: () => (!WEB && Capacitor.isNativePlatform() ? new UlozisteSqlite() : new UlozisteVPameti()),
});

/**
 * Síť pro stažení výsledků. Vyměnitelná kvůli testům; v aplikaci jde přes nativní HTTP
 * Capacitoru, ve webové verzi přes `fetch` prohlížeče.
 */
export const SIT = new InjectionToken<Sit>('sit', {
  providedIn: 'root',
  factory: () => (WEB ? sitWeb : sitCapacitor),
});

/** Běží aplikace na zařízení, kde se data opravdu uloží? */
export function maTrvaleUloziste(): boolean {
  return !WEB && Capacitor.isNativePlatform();
}
