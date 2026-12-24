# Cantoria 1.3 · build 113

Correzione del blocco a fine OCR nella build 112: il rendering della schermata Manuale usava un elenco dei momenti liturgici dichiarato soltanto nelle impostazioni del brano (ReferenceError). L'elenco per l'acquisizione ora è nello scope corretto. La barra non mostra 100% durante la verifica degli accordi.

Manuale mostra Conferma e Annulla in fondo alla scheda, dopo l'anteprima e i dati modificabili. Durante l'elaborazione Conferma è disabilitato; a riconoscimento valido salva la partitura modificabile, non verificata, con foto e metadati. Se le coordinate sono insufficienti, Conferma resta disabilitato e rimane disponibile Salva solo la foto. Annulla non salva nulla. AI mantiene il comando di avvio e Annulla, con OpenAI ancora non attivo.

Test regressione sul codice applicativo completo: riproduzione del ReferenceError precedente, rendering al termine dell'OCR con moduli reali, ordine dei pulsanti, conferma/salvataggio e annullamento, caso senza coordinate. Il bridge Vision è simulato; serve il collaudo iOS reale. TestFlight esclusivamente Xcode Cloud.
