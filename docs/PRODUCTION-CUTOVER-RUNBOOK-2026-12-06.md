# RentInOrbit produkcinio perjungimo vadovas

## Būsena ir ribos

2026-12-06: viešasis `rentall` veikia `staging`, commit ir diegimai fiksuojami komercinio paleidimo registre. Abu vieši domenai priklauso staging servisui. Production `rentall` rodo tą patį GitHub repo bei šaką, bet paskutinis vykdymas senas ir SLEEPING; yra atskiras 500 MB `rentall-data` volume ties `/data` ir tik Railway adresas. Senas production diskas nėra patvirtinta viešųjų duomenų kopija. Produkciniai saugos jungikliai paruošti nedestruktyvioje laukiančioje konfigūracijoje, bet ji neįdiegta.

Iki operatorės galutinio patvirtinimo **nejudinti domenų, neperjungti saugyklų, neatverti mokamų užsakymų**. Nekurti LIVE gavėjų ir nevykdyti tikrų operacijų. Privataus nuomotojo kelias lieka uždarytas, kol nepriklausomai patvirtintas. Jokio slapto rakto ar duomenų failo GitHub, žurnaluose ar pokalbyje.

## 1. Saugus parengimas prieš sprendimą

- Patvirtinti šaltinio ir paskirties environment, serverio diegimo ID, dabartinius domenus ir atskirų volume tapatybes. Šaltinio `rentall-volume` ir production `rentall-data` abu montuojami į `/data`, tačiau tai atskiri diskai. Šaltiniui palikti vieną rašantį procesą. Patikrinti, kad laisvos vietos paskirtyje užteks DB, nuotraukoms, WAL ir laikiniems failams. Neliesti esamo production disko turinio be atskiro sprendimo.
- [Railway volume kopijos](https://docs.railway.com/volumes/backups) atkuriamos tik toje pačioje aplinkoje ir nėra cross-environment perkėlimo būdas. Railway staging native kopijų sąrašas tuščias; tai nieko nesako apie esamą programos šifruotą S3/R2 rinkinį. Pirmiausia nustatyti naujausią iš tiesų sukurtą `commercial-v1/bundles-v1/` objektą, jo laiką, dydį ir kontrolės įrodymą. 2026-11-29 atkūrimo įrodymas yra metodo įrodymas, ne dabartinės duomenų būsenos garantija.
- Atsisiųsti patvirtintą šifruotą failą jau esamu `ops/download-encrypted-backup.mjs`, atkurti `ops/restore-encrypted-backup.mjs` į naują izoliuotą vietinį katalogą. Failai su tikrais duomenimis lieka tik autorizuotoje aplinkoje. Privatus šifravimo raktas laikomas operatorės kompiuteryje ir niekur neperduodamas. Palyginti DB vientisumą, komercinio žymeklio atitiktį, naudotojus, skelbimus, Stripe susiejimus ir visus įkeltus failus. Atkūrimo formatas pats savaime nėra komercinis volume: atkurtą `database.sqlite` ir įkėlimus parengti numatytam išdėstymui tik remiantis patikrintu šaltinio žymekliu.
- Produkcinio kodo diagnostikoje atskirai atmesti TEST ir staging konfigūracijas. Dabartinis `productionConfigReport` produkcijoje prašo v2 vėliavos net ir planuojant palaikomą v1. Neįjungti netikros v2 konfigūracijos; patikrinti, ar būtinas siauras parengties sutvarkymas, pripažįstant tik tinkamai susietą v1 kelią ir paliekant staging LIVE blokavimą.
- Parengti du atskirus Stripe raktų susiejimus ir du atskirus faktinių Workbench paskirčių parašus, nekeičiant veikiančių staging reikšmių. Patikrinti salygas: ta pati LIVE platforma, LIVE viešasis raktas, platformos ir Connect paskirčių tipai, atsargų parašų saugyklos vieta, galiojančios sutarties bei komisinio numeracijos būsena. Viešoji Stripe integracija neaktyvi iki visų veikimo įrodymų.

## 2. Ko reikia vienam galutiniam operatorės leidimui

Pateikti vieną patvirtinimo paketą: naujausios šifruotos kopijos laikas ir izoliuoto atkūrimo rezultatas, patikrinta šaltinio ir paskirties disko pora, numatytas vieno rašančio serviso langas, abu domenai ir jų HTTPS/DNS veiksmai, grįžimo veiksmų sąrašas. Atskirai nurodyti, ar leidimas apima tik duomenis ir domenus, ar taip pat vėlesnį Stripe aktyvavimą jau įvykdžius likusias sąlygas. Jokių slaptų reikšmių pakete.

## 3. Veiksmai tik po patvirtinimo

1. Suderintame lange sustabdyti **tik naujus pakeitimus** šaltinyje tiek, kiek reikia galutinei nuosekliai kopijai; lankytojų svetainės nedaryti nepasiekiamos be atskiro susitarimo. Pažymėti paskutinio leisto įrašo laiką. Sukurti bei patikrinti galutinę kopiją ir jos manifestą. Paruošti naują patvirtintą paskirties saugyklą, originalą palikti atskirai ir nenaikinti.
2. Paleisti patikrintą kodą produkcijoje su uždarytais finansais. Atskirame adrese patvirtinti sveikatą, vieną rašiklį, DB ir įkėlimų sutikrinimą, sesijos ir prisijungimo srautą, šiuo metu taikomus privačių skelbimų vartus. Iki sutapimo publikavimas ir domenai nepajudinami.
3. Perjungti `rentinorbit.com` ir `www` viename suderintame lange, sutikrinti TLS, kanoninį nukreipimą, naudotojų duomenis ir atsargines kopijas. Mokami užsakymai vis dar išjungti. Po DNS pasikeitimo patvirtinti, kad abu adresai aptarnaujami tik sutartoje produkcinėje aplinkoje, o staging negali priimti pakeitimų į aktyvius duomenis.
4. Tik atskirai sutikrinus produkcinę Stripe konfigūraciją, abi pasirašymo paskirtis ir užstato bei teisinių vartų būsenas, svarstyti finansų įjungimą tinkamoms individualios veiklos ir juridinio asmens kategorijoms. Patikrinti mokėjimų uždarymą nepatvirtintiems privatiems asmenims. Pirmą realų užsakymą atlieka operatorė.

## 4. Grįžimas nepametant naujų duomenų

Jei nepraeina disko, HTTPS, paskyrų ar finansų vartų patikra **prieš pirmą produkcinį rašymą**, grąžinti abu domenus ir patvirtintą konfigūraciją į pradines vietas, neperrašyti diskų, mokėjimus palikti uždarytus. Jei produkcija jau priėmė rašymus ar Stripe pranešimus, vien DNS grąžinimas neleistinas: pirmiausia izoliuoti rašymą, išsaugoti abu duomenų rinkinius ir nustatyti naujausią autoritetingą būseną. Po pirmų realių mokėjimų sutikrinti rezervacijas, autorizacijas, grąžinimus, pervedimus ir webhook eilę. Nepaleisti dviejų rašančių serviso kopijų. Patikrinti TLS ir būseną po atkūrimo; jokių duomenų netrinti.


## 5. Mac → Railway disko migracijos komandos (2026-12-06)

**Būsena: NO-GO perkėlimui.** Mac CLI autentifikuotas. Staging SSH skaitė tikrą konteinerį ir montuotą rentall-volume; production volume failų API / ir /commercial-v1 baigėsi SFTP inicijavimo laukimo klaida; alternatyvi production service files komanda taip pat baigėsi SFTP laukimo klaida, production SSH atsakė valdymo plokštuma, ne konteineriu. Visų keturių Bash blokų sintaksė patikrinta (bash -n); rašymo komandos nebuvo vykdytos. Naudoti Node.js 24. Produkcijos katalogų buvimas nežinomas. Neinterpretuoti klaidos kaip tuščio disko. Staging ir production prisijungimo patikros nedaro deploy. Žemiau išskirti tik skaitantys ir vėliau leidimo reikalaujantys veiksmai. Jokios komandos nesiunčia privataus rakto.

~~~bash
# Vykdyti Bash iš patikrinto RentInOrbit checkout operatorės Mac, ne iš Work.
set -euo pipefail
umask 077
P=a9cc79be-565a-4b5b-a237-09d91977f68b
S=dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77
ES=ca5aa000-83a9-40b9-b9b6-74b3602f3dde
EP=5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6
VS=0b9e5541-8e37-4e2b-928f-6f727c04d383
VP=0d3a293a-0945-4284-8eb8-f13a0f560b81
srcv() { railway volume -p "$P" -e "$ES" -s "$S" files -v "$VS" "$@"; }
dstv() { railway volume -p "$P" -e "$EP" -s "$S" files -v "$VP" "$@"; }
prodssh() { railway ssh -p "$P" -e "$EP" -s "$S" -- "$@"; }

# 1. Tik skaityti; vardus laikyti tik operatorės terminale.
railway volume -p "$P" -e "$ES" -s "$S" list --json
railway volume -p "$P" -e "$EP" -s "$S" list --json
dstv list / --json
# Jei šaknyje matomas commercial-v1, patikrinti jį atskirai:
# dstv list /commercial-v1 --json
prodssh sh -c 'set -eu; test "$RAILWAY_ENVIRONMENT_ID" = 5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6; test "$RAILWAY_VOLUME_NAME" = rentall-data; test "$RAILWAY_VOLUME_MOUNT_PATH" = /data; df -Pk /data; if test -e /data/commercial-v1 || test -L /data/commercial-v1; then echo COMMERCIAL_TARGET_EXISTS; else echo COMMERCIAL_TARGET_ABSENT; fi; echo PRODUCTION_VOLUME_PROOF_OK'
~~~

Jei failų prieiga nepraeina, Work su operatorės atskiru leidimu turi paruošti produkcijos saugyklą aptarnaujantį izoliuotą, finansams ir verslo duomenų rašymui uždarytą procesą, be viešo domeno ir be senos programos paleidimo prieš disko nustatymą. Prireikus naudoti patvirtintą naują tuščią paskirties diską, o ne perrašyti ankstesnį. Negalima to atlikti naudojantis pre-deploy komanda: Railway tuo metu nemontuoja volume. Alternatyva prieinamam konteineriui yra dokumentuotas railway service files arba SSH/SFTP; neperduoti DB per viešą URL. Sėkmė yra faktinis disko pavadinimas, aplinkos ID ir df iš konteinerio, ne valdymo API atsakymas. Paskirties laisvą vietą sutikrinti su išskleistų failų dydžiu, antrai kopijai rezervuota vieta ir SQLite veikimo atsarga. Jei trūksta vietos ar yra įrašų – STOP.

**Repeticija / galutinės kopijos ruošimas.** Nekopijuoti veikiančio commercial.sqlite atskirai nuo WAL – staging aktyviai turi WAL ir SHM. 15:51 LT kopijos SHA-256 ir 06:51 LT kopijos atkūrimo nekartoti. Galutiniam perkėlimui reikia **naujos** kopijos po sutarto naujų rašymų pristabdymo (užsakymai, vartotojų pakeitimai, foniniai darbai ir webhook rašymas); įsitikinti, kad programos koordinuotas šifruotas kopijavimas baigėsi, pasirinkti būtent tą .enc ir jos atskirai užfiksuotą SHA-256. Patikimas žymeklis imamas iš to paties šaltinio. Žemiau atkurti lokaliai; atsisiuntimo procesui neduoti rakto kelio, o atkūrimo procesui neduoti Railway aplinkos kintamųjų. Iš tikrų failų neskelbti vardų ar eilučių.

~~~bash
# 2. Po sutarto rašymo pristabdymo ir koordinuotos galutinės kopijos.
: "${FINAL_OBJECT:?reikalingas galutinės kopijos objekto kelias}"
: "${FINAL_SHA256:?reikalingas patvirtintas galutinės kopijos SHA-256}"
: "${MAC_BACKUP_PRIVATE_KEY:?nurodyti jau esantį privatų raktą Mac}"
LOCAL=$(mktemp -d /private/tmp/rio-final.XXXXXXXX)
railway run --no-local -p "$P" -e "$ES" -s "$S" -- node ops/download-encrypted-backup.mjs --key "$FINAL_OBJECT" --output "$LOCAL/final.enc"
printf '%s  %s\n' "$FINAL_SHA256" "$LOCAL/final.enc" | shasum -a 256 -c -
node ops/restore-encrypted-backup.mjs --bundle "$LOCAL/final.enc" --private-key "$MAC_BACKUP_PRIVATE_KEY" --target "$LOCAL/restore"
test "$(sqlite3 "file:$LOCAL/restore/database.sqlite?immutable=1&mode=ro" 'PRAGMA integrity_check;')" = ok
mkdir -m 700 "$LOCAL/candidate"
cp "$LOCAL/restore/database.sqlite" "$LOCAL/candidate/commercial.sqlite"
cp -R "$LOCAL/restore/uploads" "$LOCAL/candidate/uploads"
srcv download /commercial-v1/.rentinorbit-commercial.json "$LOCAL/candidate/.rentinorbit-commercial.json" --json
node ops/verify-commercial-cutover.mjs "$LOCAL/restore" "$LOCAL/candidate"
du -sk "$LOCAL/candidate"
~~~

**Neatlikta ir šiuo metu neleidžiama: rašymas į production.** Po sėkmingos 1 dalies, atskiro operatorės leidimo ir Work suderinimo su vieno rašiklio sustabdymu: kelti tik SQLite, uploads ir patikrintą žymeklį į unikalų tarpinį katalogą tame pačiame production diske; nekelti šifravimo rakto, tarpinio .enc, senų sidecar failų ar kitų vietinių duomenų. Peržiūrėti target katalogo vardą ir patvirtinti, kad jo nėra. Jei tikslo /data/commercial-v1 katalogas egzistuoja, STOP; nei sujungti, nei pervadinti esamo turinio automatiškai.

~~~bash
# 3. TIK GAVUS ATSKIRĄ LEIDIMĄ. Nėra --overwrite.
TAG=$(basename "$LOCAL")
INCOMING="/.rentinorbit-incoming-$TAG"
dstv upload "$LOCAL/candidate" "$INCOMING" --concurrency 1 --json
dstv download "$INCOMING" "$LOCAL/readback" --concurrency 1 --json
node ops/verify-commercial-cutover.mjs "$LOCAL/candidate" "$LOCAL/readback"
# Pinning tikslūs target, aplinkos ir tarpinės vietos patikrinimai.
# Siunčiamas tik lokaliai suformuotas saugaus formato kelias, ne paslaptys.
case "$TAG" in rio-final.*) ;; *) exit 61 ;; esac
case "$TAG" in *[!A-Za-z0-9._-]*) exit 62 ;; esac
prodssh sh -c "set -eu; test \"\$RAILWAY_ENVIRONMENT_ID\" = '$EP'; test \"\$RAILWAY_VOLUME_NAME\" = rentall-data; test \"\$RAILWAY_VOLUME_MOUNT_PATH\" = /data; test -d '/data$INCOMING'; test ! -L '/data$INCOMING'; test ! -e /data/commercial-v1; test ! -L /data/commercial-v1; mv -nT -- '/data$INCOMING' /data/commercial-v1; test ! -e '/data$INCOMING'; test -f /data/commercial-v1/commercial.sqlite; echo TARGET_PROMOTED"
# Prieš paleidžiant produkcijos aplikaciją pakartoti tik paskirties nuskaitymą.
dstv download /commercial-v1 "$LOCAL/promoted-readback" --concurrency 1 --json
node ops/verify-commercial-cutover.mjs "$LOCAL/candidate" "$LOCAL/promoted-readback"
~~~

Nepasikliauti SSH exit kodu be TARGET_PROMOTED (valdymo plokštuma gali atsakyti sėkmingu kodu). Jei tikrinimas nepraeina, nediegti aplikacijos, išsaugoti abu rinkinius ir sustabdyti darbo seką. Tik po sėkmingo sutikrinimo Work gali paleisti programą pagal atskirą leidimą, be domenų perjungimo ir uždarytais finansais. Atskirai patikrinti, kad teisingas volume yra prijungtas ir aplikacija naudoja /data/commercial-v1, o ne seną /data duomenų bazę.

**Grįžimas.** Iki viešo perjungimo neliesti domenų ir nešalinti tarpinės kopijos; jei po perjungimo dar nebuvo jokių rašymų į production, Work grąžina abu domenus ir vienintelį leidžiamą rašiklį į staging pagal 4 dalį. Jei reikia atlaisvinti production katalogo vardą ir aiškiai įrodyta, jog nuo patalpinimo neegzistuoja naujų rašymų, išjungti production aplikacijos rašymą ir palikti kandidatą kaip karantinuotą katalogą (be trynimo). Prieš pervadinant iš naujo sutikrinti su lokalia tikrinta kopija:

~~~bash
# Tik po grįžimo leidimo, įrodžius, kad production nieko naujo neįrašė.
dstv download /commercial-v1 "$LOCAL/rollback-readback" --concurrency 1 --json
node ops/verify-commercial-cutover.mjs "$LOCAL/candidate" "$LOCAL/rollback-readback"
case "$TAG" in rio-final.*) ;; *) exit 61 ;; esac
case "$TAG" in *[!A-Za-z0-9._-]*) exit 62 ;; esac
prodssh sh -c "set -eu; test \"\$RAILWAY_ENVIRONMENT_ID\" = '$EP'; test \"\$RAILWAY_VOLUME_NAME\" = rentall-data; test \"\$RAILWAY_VOLUME_MOUNT_PATH\" = /data; test -d /data/commercial-v1; test ! -L /data/commercial-v1; test ! -e '/data/.rentinorbit-rollback-$TAG'; test ! -L '/data/.rentinorbit-rollback-$TAG'; mv -nT -- /data/commercial-v1 '/data/.rentinorbit-rollback-$TAG'; test ! -e /data/commercial-v1; echo TARGET_QUARANTINED"
~~~

Jei production jau vykdė rašymus ar apdorojo Stripe įvykį, aukščiau nurodyto grįžimo nevykdyti; pirmiausia išsaugoti abi būsenas ir sutikrinti faktines operacijas. Įrašus ar diskus trinti draudžiama.

Oficialūs šaltiniai: [Railway volume failų komandos](https://docs.railway.com/cli/volume), [Railway SSH ir SFTP](https://docs.railway.com/cli/ssh), [volume prieinamumas proceso gyvavimo metu](https://docs.railway.com/volumes#volume-availability).
