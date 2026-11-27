# Byggplattan

En pixlig byggplatta för barn 4–7 år. Barnet fyller en streckad ritning på en 8×8-platta med
trä, sten och löv. När rutorna är fyllda reser sig en färdig sak: en pall, en bro, en koja och
en eldstad. Sedan väntar fri lek på samma platta.

Live: https://byggplattan.shipholm.dev/

## Mekaniken

- **Ett-till-ett:** varje streckad ruta ska ha exakt en kloss. Ritningen *är* antalet — ingen
  siffra att tolka, ingen tidspress.
- **Materialval:** trä, sten och löv. Fel kloss studsar tillbaka med ett mjukt ljud och Kotten
  säger vad som ska ligga där. Inget tas bort, inget straffas.
- **Dra för att måla:** tryck på en ruta eller dra fingret över flera. Ett tryck på en lagd
  kloss tar bort den; TÖM tömmer hela plattan.
- **Ritningarna** (8×8, `rows` i `app.js`): pall 4 trä + 2 sten, bro 6 trä + 2 sten,
  koja 6 trä + 6 löv, eldstad 10 sten + 2 trä.
- **Belöning:** saken byggs med en animation, stjärnor sprutar, en stjärna fylls i och antalet
  byggda saker sparas i `localStorage` (`byggplattan-byggt`). Efter fyra saker: festskärm.

## Filer

- `index.html` – canvas, manifest, Lgr22-märke.
- `app.js` – allt: layout (porträtt/landskap), ritningar, klossar, ljud (WebAudio), röst
  (inspelade mp3-filer, Shipholm TTS), animationer, testkrok `window.__bp`.
- `kotten.js` – maskoten, kopierad från `verktyg/kotten/`.
- `sw.js` – cache-first, `kotten-byggplattan-v1`.
- `larare.html` – målgrupp, vad som tränas, Lgr22-koppling.

## Testkrok

`__bp.state()` läser läget, `__bp.start()` / `__bp.free()` startar lägena, `__bp.pick(m)`,
`__bp.tap(c, r)`, `__bp.tapHit(id)`, `__bp.solve()` fyller ritningen och `__bp.clear()` tömmer.
`__bp.state().errs` ska vara 0 efter en genomspelning.

## Testad

Genomspelad med riktiga pekare i 1194×834, 834×1194, 1024×768 och 768×1024: alla fyra
ritningar, fel material, borttagning, TÖM, fritt bygge och drag över sex rutor. Inga JS-fel.