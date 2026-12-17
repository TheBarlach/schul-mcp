# SDU i VS Code på Windows
Kør i PowerShell fra projektroden med Bun 1.4+ og Edge eller Chrome installeret.

    git pull --ff-only
    bun install --frozen-lockfile
    code Browser.code-workspace

Vælg MCP: List Servers i kommandopaletten og start sdu-browser. Brug Copilot Chat i Agent-tilstand. Bed den bruge sdu_open. Log selv ind i det separate vindue og åbn de relevante SDU-faner. Bed derefter om sdu_tabs og sdu_read for den ønskede fane. Hvis en side kræver login igen, så log selv ind igen.

Ved problemer kan du stoppe serveren og køre bun browser.mjs --check i terminalen. Luk testvinduet før genstart. Kun én instans kan bruge profilen ad gangen.

Denne variant læser synlig tekst på åbne sider under https://sdu.itslearning.com og har ingen klik- eller skriveværktøjer. Den dækker ikke lukkede sider, eksterne værktøjer eller filindhold generelt. De 13 API-værktøjer hører til en separat variant. Ingen OAuth-opsætning er nødvendig her.

Browserprofilen under %LOCALAPPDATA%\\SDU-itslearning-MCP\\Browser kan indeholde aktive sessioner. Del den aldrig. Log ud og luk vinduet før du evt. sletter profilen. Fanetitler og læst tekst kan sendes til din AI-udbyder og kan indeholde personoplysninger. Godkend kun læsning af sider, du må dele. Brug ikke denne profil til andet.
