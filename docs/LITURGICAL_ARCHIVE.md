# Archivio liturgico Cantoria v1

Accetta JSON da HTTPS (server con CORS) o da File. Il fornitore deve avere autorizzazione alla distribuzione e memorizzazione offline. Nessuna fonte ufficiale CEI è preconfigurata. Schema: format="cantoria-liturgical-archive", formatVersion=1, version/source/rights (stringhe), days (mappa YYYY-MM-DD|roman o YYYY-MM-DD|ambrosian verso ID celebrazione), celebrations (mappa ID celebrazione verso oggetti ID GRAFCET/testo).

Esempio sintetico (non liturgico):
```json
{"format":"cantoria-liturgical-archive","formatVersion":1,"version":"test","source":"Esempio sintetico","rights":"Solo test","days":{"2026-12-06|roman":"example"},"celebrations":{"example":{"gospel":"Testo sintetico"}}}
```

ID principali: reading1, psalm, reading2, gospel, collect, alleluia, acclamation, offer-prayer, preface, postcommunion, greeting, penitential, gloria, creed, prayers, sanctus, eucharist, memorial, doxology, father, peace, agnus, blessing, entrance, communion, final, after-gospel, fraction, offertory, thanks, homily, start, end.

Copertura esplicita per data e rito; una celebrazione può essere associata a molte date senza duplicati. Il fornitore risolve precedenze, varianti e calendari locali prima di produrre il file. Non viene scelto un testo di altra data per colmare assenze. Varianti della stessa data non ancora selezionabili. Importazione atomica IndexedDB, separata dai brani, limite 40 MiB. Testi manuali prioritari; l'archivio è separato dal backup dei brani e può essere reinstallato.

## Build 96
La UI utente non accetta più URL o file. Il pulsante legge il manifesto remoto `liturgical-archive-manifest.json` su GitHub Pages; solo una fonte autorizzata configurata dal manutentore può essere scaricata. Il manifesto attuale dichiara la fonte indisponibile. Non pubblicare un endpoint sostitutivo con testi non ufficiali. L'archivio precedente rimane intatto in caso di errore.
