# Sutarčių ir ginčų duomenys: tikslai, apimtis ir terminų projektas

**Operatorė patvirtino 2026-11-29.** Taikomi duomenų kiekio mažinimo,
privalomų teisinių terminų ir dokumentuotų ginčų išimčių principai.
Automatinė realių duomenų valymo užduotis neįjungta. Šis projektas pakeičia ankstesnį bendrą „sutartys ir ginčai 10 metų“
pasiūlymą. Tik apskaitai privalomi dokumentai nėra pasirenkami sutrumpinti.

## Pagrindas ir ribos

BDAR saugojimo ribojimas ir duomenų kiekio mažinimas reikalauja susieti
kiekvieną laukų grupę su konkrečiu tikslu. VDAI rekomenduoja vertinti tikslą,
teisinę prievolę ir taikytiną reikalavimo rūšį; vien galimybė, kad duomenų
„kada nors reikės“, nepateisina neriboto saugojimo. Rekomendacija skirta skolų
administravimui, todėl čia taikomas jos bendras principas, o ne automatiškai
perkeliami svetimos veiklos terminai.

CK 1.125 bendrasis ieškinio senaties terminas nėra visų nuomos duomenų
saugojimo pareiga. Specialios reikalavimų rūšys gali turėti kitus terminus
(pvz., žalos atlyginimas). Termino pradžiai reikšmingas teisės pažeidimo
sužinojimas; sustabdymas, nutraukimas, teismo byla ar vykdymas vertinami atskirai.
Tai nėra universali „10 metų nuo paskyros sukūrimo“ formulė. Aktualių CK
pilnų tekstų automatinė prieiga šios patikros metu grąžino 403; konkretų
senaties taikymą ginčui operatorė dokumentuoja su teisine pagalba, jei reikia.

## Konkrečios kategorijos

| Kategorija / būtini laukai | Tikslas | Siūlomas terminas ir pradžia | Kodėl ne visi duomenys 10 metų |
|---|---|---|---|
| Minimalus galutinės sutarties įrodymas: šalių vardai/pavadinimai ir būtinas identifikavimas, daikto ID/aprašas, laikotarpis, kaina, galutinės sąlygos, atskirų patvirtinimų datos ir versijų/hash įrodymai | Sutarties sudarymo ir įvykdymo bei konkrečių sutartinių reikalavimų gynimas | Iki 10 metų nuo visų prievolių įvykdymo, tik išsaugotam minimaliam archyviniam įrašui, patvirtinus teisėto intereso/būtinumo vertinimą | Neapima profilio kopijų, viso pokalbio, visų nuotraukų, slaptažodžių ar vienkartinių kodų; tai pasiūlymas, ne visiems laukams įstatymo nustatytas minimumas |
| Perdavimo / grąžinimo būklės nuotraukos, konkretaus sugadinimo aprašas, nuostolio dokumentai | Daikto būklės ir galimos žalos reikalavimo įrodymas | Iki 3 metų po grąžinimo ir būklės įvertinimo, jei nėra ginčo; reikalingą konkrečios žalos bylą perkelti į tikslinį sulaikymą | Orientuota į žalos įrodymą, ne visos galerijos saugojimą; 3 metų taikymas / pradžia konkrečiam reikalavimui peržiūrimi, o ne automatiškai laikomi galutine senaties išvada |
| Tik atsiėmimo/pristatymo logistika: adresas, papildomas telefonas, laikinai pateiktos instrukcijos | Įvykdyti perdavimą ir ištaisyti artimo laikotarpio neatitikimus | 90 d. po sėkmingo grąžinimo, jei nėra ginčo | Adreso/telefono kopijų nereikia laikyti 10 metų vien dėl to, kad egzistuoja sutartis; išimtis tik dokumentuotam konkrečiam įrodymui |
| Pokalbių logistinės žinutės ir pertekliniai priedai | Nuomos organizavimas | 90 d. po nuomos užbaigimo | Esminį sutarties pakeitimą išskirti kaip minimalų sutarties įrodymą; nelaikyti viso pokalbio 10 metų |
| Įprastas klausimas, neperaugęs į ginčą dėl konkretaus reikalavimo | Aptarnavimas | 12 mėn. po išsprendimo | Šis terminas operatorės jau patvirtintas; išimtis dokumentuota |
| Uždaryto ginčo papildomi susirašinėjimai / priedai | Konkretaus reikalavimo gynimas | Projektas: iki 3 metų po galutinio užbaigimo; iškart pašalinti dublius ir nereikšmingą medžiagą | Ne bendras viso failo 10 metų archyvas. Teismo ar vykdymo dokumentams / kitokiam reikalavimui gali reikėti tikslinės išimties |
| Atvira pretenzija, teismo byla ar nebaigtas vykdymas | Konkretus teisinis reikalavimas | Tik reikalingi duomenys iki pagrindo išnykimo; kas 6 mėn. peržiūrėti sulaikymą, užbaigus nustatyti taikytiną kategorijos datą | Ne „amžinai“ ir ne visas naudotojo profilis. Registre fiksuoti pagrindą, duomenų apimtį, atsakingą asmenį ir kitą peržiūrą |
| SF, kreditinės, apskaitos registrai ir būtini finansinę operaciją pagrindžiantys įrašai | Mokesčiai ir apskaita | Ne mažiau kaip 10 metų pagal taikytinas apskaitos taisykles | Privalomą dokumentą atskirti nuo operacinės diagnostikos; sutartis / žinutė automatiškai netampa visa apimtimi apskaitos registru |
| Techninė patvirtinimo diagnostika: pilnas IP, user-agent, įrenginio detalės | Saugumo incidento analizė | Projektas: 90 d., tada šalinti / anonimizuoti, jei nėra konkretaus incidento | Ilgiau gali likti tik minimalus patvirtinimo faktas ir jo autentiškumui būtini duomenys; nereikia visos įrenginio istorijos |
| Vienkartinis perdavimo / atkūrimo kodas ar žetonas | Vienkartinio veiksmo autentifikavimas | Galiojimas pagal konkretaus mechanizmo faktinę konfigūraciją; po panaudojimo netinka atkūrimui. Neįtraukti slapto kodo į ilgalaikį archyvą | Galiojimo pabaiga nėra fizinio šalinimo SLA; valymo įgyvendinimas ir tikra žetono forma tikrinami atskirai |

**Peržiūros sprendimas:** patvirtinti kiekvienos eilutės tikslą ir apimtį,
ne vien skaičių. Minimizavimo ir teisėto intereso išvada sutarties branduoliui
fiksuojama atskirai. Nepatvirtintų terminų nelaikyti jau veikiančiomis taisyklėmis.

Kopijos: atkuriant kopiją taikyti po jos sukūrimo įvykdytų šalinimų registrą.
2026-11-29 komercinės saugyklos grafikas patvirtintas kas 6 val., iki 28
naujausių kopijų ir 7 dienų riba toje pačioje kopijų grupėje po sėkmingo
suplanuoto kopijavimo. Prastovos ir nepavykęs kopijavimas atideda valymą.
Vienkartinis atkūrimo bandymas senų kopijų nešalino. Infrastruktūros žurnalų
fizinio ištrynimo termino neprilyginti sutarties ar apskaitos terminui.

## Paskyros, skelbimai ir prašymai

Papildomi operatorės patvirtinti terminai. Prieš taikant konkrečiam įrašui
patikrinti faktines saugojimo vietas ir teisines išimtis.

| Kategorija | Siūloma tvarka | Tikslas |
|---|---|---|
| Paskyra | Aktyvią saugoti, kol teikiama paslauga. Uždarius pašalinti arba nuasmeninti neprivalomus profilio duomenis per 30 dienų, išskyrus dokumentuotą sulaikymą. | Suteikti prieigą ir užbaigti uždarymą. |
| Neaktyvi paskyra | Po 24 mėn. be prisijungimo ir aktyvių rezervacijų peržiūrėti, pranešti, duoti 30 d. atsakyti. | Nelikti neribotai saugomų nenaudojamų paskyrų. |
| Pašalintas arba atmestas skelbimas | Skelbimo kopiją ir nesusietas nuotraukas peržiūrėti ir pašalinti per 90 d., jei neliko aktyvios rezervacijos, apeliacijos ar pagrįstos išimties. | Palikti laiką klaidoms ir skundams išspręsti. |
| Privatumo prašymas | Minimalų įvykdymo įrodymą saugoti iki 3 metų po uždarymo. Tapatybės dokumento kopiją, jei jos išimtinai prireikė, pašalinti po tapatybės patikros, jeigu nėra teisinės prievolės. | Atskaityti už prašymo įvykdymą ir mažinti jautrių duomenų apimtį. |

## Rankinė peržiūra

Paleisti `node ops/review-data-retention.mjs /privatus/kelias/inventorius.json`.
Įvestis yra objektas su `asOf` (YYYY-MM-DD) ir `records` (masyvas). Kiekvienam
įrašui pateikti vidinį `id`, `category` ir patvirtintą `triggerDate`.
Neįtraukti el. pašto adresų, dokumentų, žetonų ar žinučių. Kategorijų vardai
nurodyti įrankio taisyklėse. Pradžios data atitinka lentelėje nurodytą įvykį.
Neaktyvios paskyros terminas skaičiuojamas nuo veiklos pabaigos, o faktinio
pranešimo data pateikiama kaip `notifiedOn`. Aktyviems įrašams naudoti
`active: true`. Dokumentuotam sulaikymui naudoti `legalHold` arba
`disputeHold` ir `holdReviewedOn`. Sutartiniam įrodymui būtinas dokumentuotas
būtinumo vertinimas prieš nustatant `necessityReviewed: true`.

Rezultatas nurodo, ką peržiūrėti rankiniu būdu. Apskaitos įrašus įrankis visada
palieka atskirai įstatymų terminų peržiūrai. Prieš vykdydama konkretų
šalinimą operatorė sutikrina susijusius įrašus, sulaikymus ir teisės aktuose
nustatytus terminus, fiksuoja sprendimą ir žymi jį atkūrimo registre.
Įrankis neskaito veikiančios duomenų bazės ir negali keisti duomenų.

## Oficialūs šaltiniai (2026-11-21)

- VDAI, saugojimo ribojimas ir konkretaus tikslo / reikalavimo vertinimas, p. 5–6:
  https://vdai.lrv.lt/uploads/vdai/documents/files/Rekomendacija%20del%20%20skolininku%20asmens%20duomenu%202021-12-28.pdf
- CK aktualus teisės aktas (automatinė pilno teksto prieiga 403):
  https://www.e-tar.lt/portal/lt/legalAct/TAR.8A39C83848CB/asr
- VMI apskaitos dokumentų / registrų minimumas:
  https://www.vmi.lt/evmi/lt/buhalterin%C4%97s-apskaitos-tvarkymas3
