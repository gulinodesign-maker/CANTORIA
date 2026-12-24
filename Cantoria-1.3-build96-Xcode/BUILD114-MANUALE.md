# Cantoria 1.3 – build 114

Base: sorgenti della build 113 presenti nel progetto di lavoro. Modifiche integrate nei sorgenti del progetto Xcode.

## Diagnosi
- Il file T2 contiene 18 righe di testo (14 musicali, 3 artefatti d'interfaccia/titolo, 1 accordo isolato erroneamente cantato), 44 accordi ancorati, una sezione. Il riferimento contiene 14 righe, due sezioni e 50 accordi.
- Il parser esclude indicatori di orario/pagina e un'intestazione danneggiata prima del primo blocco musicale; riconosce accordi isolati con iniziale maiuscola quando la riga sottostante e le coordinate confermano il ruolo musicale; ricava le strofe separate da un distacco verticale rilevante.
- I caratteri misurati sono distinti dai caratteri interpolati; separa le celle musicali interne alla parola nei punti degli accordi, non spaccia l'interpolazione per sillabazione linguistica esatta.
- Secondo passaggio Apple Vision (.fast), con riconciliazione conservativa che accetta solo simboli realmente OCR-localizzati in una fascia accordi, non sovrapposti agli originali. Se fallisce, l'OCR primario resta utilizzabile. Non deduce gli accordi assenti da quelli del riferimento.
- Editor del draft: testo e accordi inline tra parentesi quadre, intestazioni `# STROFA`. Le righe immutate conservano geometria e gli accordi delle righe editate seguono il punto indicato dall'utente, senza coordinate fabricate. Conferma resta disponibile con struttura valida. Il testo OCR grezzo è conservato nella diagnostica.

## Verifiche
- `node scripts/test-build114-geometry.cjs`
- `node scripts/test-build114-confirm.mjs` (render e submit effettivi dell'app, entrambi gli HTML, bridge Vision simulato)
- `node scripts/test-build113-confirm.mjs` (render/salvataggio/annulla/assenza coordinate)
- `node scripts/test-photo-ocr.js`
- `node scripts/replay-t2-geometry.cjs /percorso/Cantoria-T2.cantoria.json`: replay parziale delle coordinate già esportate, 14 righe e 45 accordi in 2 strofe da 7 righe. I 5 accordi non presenti in T2 richiedono un nuovo OCR; la seconda passata non è stata provata su iPhone.
- Test geografici originali passati escluse le asserzioni di packaging GitHub (workflow non presente nello snapshot). Non compilato con Xcode/Swift: serve Mac/Xcode Cloud e collaudo reale.

## Integrazione
Il modulo `score-geometry.js` resta sincronizzato con quello nell'asset `ios/App/App/public/`. TestFlight esclusivamente Xcode Cloud.
