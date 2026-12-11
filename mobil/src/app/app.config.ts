import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
  PreloadAllModules,
  provideRouter,
  withComponentInputBinding,
  withHashLocation,
  withInMemoryScrolling,
  withPreloading,
} from '@angular/router';
import { routes } from './app.routes';
import { WEB } from './data/rezim.js';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Parametry cesty se vážou rovnou na vstupy komponent (detail tiketu bere id).
    // Web jede přes `#/…`: server pak vydává jen index.html a nepotřebuje přepisovat cesty
    // obrazovek, takže .htaccess backendu zůstává úzký. Kód všech (čtyř) webových obrazovek
    // se navíc načte hned po startu: jinak by si prohlížeč obrazovku výsledku vyžádal až po
    // odeslání tiketu — server by v logu odlišil návštěvu formuláře od kontroly a bez sítě
    // by se výsledek po stažení výsledků vůbec nezobrazil.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
      ...(WEB ? [withHashLocation(), withPreloading(PreloadAllModules)] : []),
    ),
  ],
};
