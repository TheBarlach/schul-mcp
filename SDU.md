# SDU · VS Code
Eksperimentel udvidelse af Ludoo0/schul-mcp d2aa341e12ccc88e7ce59924903c5dfb8747510d.
Åbn SDU.code-workspace i VS Code med Bun 1.4+ installeret. Kør bun install --frozen-lockfile.

Bed SDU/itslearning om at bekræfte adgang til itslearning REST API for en offentlig desktopklient med Authorization Code, PKCE S256, state og refresh tokens. Bed om et client ID, godkendelses-URL på https://sdu.itslearning.com og evt. scopes til læseadgang. Registrér præcis http://127.0.0.1:53682/callback. Denne prototype forudsætter disse funktioner. Brug ikke Microsoft Graph eller mobilappens ID.

Kør bun sdu.ts configure og derefter bun sdu.ts login. Log ind hos SDU og kontrollér appnavn og rettigheder. Efter succes skal du vælge MCP: List Servers i kommandopaletten og starte itslearning-sdu. Bed Copilot om at vise dine fag. Ved udløb stoppes serveren før nyt login og genstart. Brug kun én instans.

Refresh token ligger ukrypteret i state.json under %LOCALAPPDATA%\.itslearning-sdu. Hold mappen privat. Slet mappen ved lokal afkobling og tilbagekald også adgangen hos udbyderen. Indhold fra MCP kan blive sendt til din AI-udbyder.

