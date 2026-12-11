import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { WEB } from './data/rezim.js';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Parametry cesty se vážou rovnou na vstupy komponent (detail tiketu bere id).
    // Web jede přes `#/…`: server pak vydává jen index.html a nepotřebuje přepisovat cesty
    // obrazovek, takže .htaccess backendu zůstává úzký.
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
      ...(WEB ? [withHashLocation()] : []),
    ),
  ],
};
