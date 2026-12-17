# SDU-browser i VS Code
På Windows med Bun 1.4+ og Edge eller Chrome skal du åbne projektmappen med code . og bruge .vscode/mcp.json. Hvis itslearning allerede kører, skal du blot hente ændringerne med git pull --ff-only og genstarte serveren under MCP: List Servers.

Ved ny installation skal du først køre bun install --frozen-lockfile. Tilføj en lokal stdio-server med navnet itslearning under MCP: Add Server. Find stien til Bun med (Get-Command bun).Source i PowerShell og brug den som command. Brug den fulde sti til browser.mjs som eneste argument.

Bed Copilot bruge sdu_open, log selv ind med SDU Office 365, og gå til faglisten. sdu_tabs giver fane-id'er. sdu_links finder synlige links på fanen. sdu_follow åbner et af disse links i en ny fane. sdu_read læser teksten. Brug next eller offset til lange lister og sider.

Prøv "Find Cloud Computing Continuum med sdu_links, åbn det med sdu_follow, og brug sdu_read til at opsummere deadlines. Angiv hvilke sider du faktisk har læst."

Kun udvalgte interne linktyper understøttes. Knapper, eksterne værktøjer, filer og ukendte linkformater kan kræve manuel åbning. Et besøg kan markere noget som læst. Manglende oplysninger beviser ikke, at der ingen opgaver er. Værktøjerne kan ikke aflevere eller redigere. De 13 API-værktøjer hører til en separat variant.

Ved problemer kan du stoppe serveren og køre bun browser.mjs --check i terminalen. Luk testvinduet før genstart. Kun én instans kan bruge profilen ad gangen.
Browserprofilen under %LOCALAPPDATA%\\SDU-itslearning-MCP\\Browser kan indeholde aktive sessioner. Del den aldrig. Log ud og luk vinduet før du evt. sletter profilen. Fanetitler og læst tekst kan sendes til din AI-udbyder og kan indeholde personoplysninger. Godkend kun læsning af sider, du må dele. Brug ikke denne profil til andet.
