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
