# CANTORIA Android

Progetto Android indipendente in `Android/`, basato sull'implementazione Android build 1 (base comune iOS 92). Nessuna modifica alla pipeline iOS. Android 1.0, build 2 introduce il canale di aggiornamento; Cantoria AI delle ultime build iOS non è ancora portata.

## Download e distribuzione (dopo prima pubblicazione)
- APK: https://github.com/gulinodesign-maker/CANTORIA/releases/download/android-latest/Cantoria.apk
- Manifest: https://github.com/gulinodesign-maker/CANTORIA/releases/download/android-latest/update.json
- Workflow: Actions → Cantoria Android. Il workflow produce APK debug di prova e APK firmato ufficiale (solo main, con segreti configurati). Nessun Google Play.

## Aggiornamenti
Impostazioni → Aggiornamenti → Verifica aggiornamenti → Scarica e installa. Il bridge nativo verifica il manifest HTTPS, package, versione crescente, SHA-256 e firma uguale all'app installata prima di aprire l'installatore Android. Android richiede la conferma dell'utente e, se necessario, l'autorizzazione per installare app da questa fonte. Non disinstalla l'app o cancella i dati. Aumentare sempre `web/release.json` build per ogni APK ufficiale.

## Firma permanente – configurazione una tantum
Usare un keystore PKCS12 dedicato a Cantoria e alias `cantoria`, con password robusta. Conservare il backup offline privato. Non committare mai il keystore o le password. Nei segreti GitHub Actions del repository configurare:
- `CANTORIA_ANDROID_KEYSTORE_B64`: base64 del PKCS12, senza ritorni a capo.
- `CANTORIA_ANDROID_KEYSTORE_PASSWORD`: password del keystore e chiave.

Se non configurati, la CI genera solo artefatti di test e non sostituisce il link ufficiale. Utilizzare sempre la stessa chiave per tutte le versioni. Il vecchio APK build 1 era debug: non presumere compatibilità con la firma ufficiale (fare backup e importarlo dopo l'eventuale unica reinstallazione).

## Compilazione locale
Node 22+, JDK 21, piattaforma Android 36 e Build Tools 36.0.0:
`npm ci`, `bash tests/verify.sh`, `npm run build:debug`. Per Android Studio eseguire `npm ci && npm run sync` e aprire `android/`.

## Collaudo
Prima distribuzione: test su Android fisico, aggiornamento da versione ufficiale N a N+1, preservazione biblioteca e messe, autorizzazione installazione, firma errata e ripristino backup. Verificare su telefono e tablet MIDI, OCR, acquisizione e layout.
