# Atšauktos komercinės rezervacijos atsiskaitymas

Būsena: izoliuotas vykdymas su sintetiniu Stripe pakaitalu įgyvendintas. 13 punktas atviras. Jokio LIVE leidimo.

- Prieš bet kokį finansinį veiksmą patikrinti autentifikuotą atšaukimo teisę, išsaugotą sutarties redakciją, pradžios laiką, mokėjimo susiejimą ir ginčų sulaikymus.
- Vieną kartą užfiksuoti atšaukimo momentą, bruto sumą, grąžinimo sumą ir paskirstymą pagal commercial-cancellation-preview.js. Pakartojimas negali perskaičiuoti sumos pagal naują laiką.
- 100 %: išlaikyti esamą viso refund kelią; nėra komisinio dokumento ir išmokos.
- 75 %, 50 % ir 0 %: siūlomas 15/85 paskirstymas nuo negrąžintos sumos; Stripe kaštus dengia platforma. Galutinis operatorės patvirtinimas ir apskaitos bei vartotojų teisių peržiūra būtini.
- Nulinis refund nėra Stripe refund objektas; užfiksuoti sprendimą tik sutikrinus mokėjimą ir tai, kad nėra kito refund ar ginčo.
- Dalinio refund atveju patvirtinti tikslų Stripe refund ID, sumą, valiutą, Charge/PaymentIntent ir succeeded būseną. Nepakanka webhook kūno.
- Neatlaisvinti finansinio sulaikymo vien dėl atšaukimo. Atskirai tikrinti gavėjo susiejimą, išmokos teisėtumą, faktinį balansą ir visą susijusių pervedimų istoriją.
- Atskirai nuo fizinio grąžinimo kelio įgyvendinti atšaukimo komisinio dokumentą ir patvarią pervedimo komandą vienoje transakcijoje. Nekeisti pirminio mokėjimo binding ar istorinių dokumentų.
- Patvarūs komandų raktai, sumų digest, provider readback, webhook dedup, avarijos atkūrimas ir draudimas kurti naują raktą neaiškiai operacijai.
- `SCT_FULL_REFUND_ONLY` apsauga naudojama visuose įprastuose komerciniuose paleidimuose. Atšaukimo atsiskaitymas įjungiamas tik kai procesas ir konfigūracija pažymėti NODE_ENV=test bei COMMERCIAL_CANCELLATION_REHEARSAL=true. Bandomoji komisinių serija yra TEST-RIO.

## Priėmimas
Izoliuota DB ir Stripe pakaitalai: visi keturi scenarijai, atšaukimo laiko ribos, pakartojimai, nepakankamas balansas, ginčas, išorinis refund, nutrūkimas prieš ir po kiekvienos provider operacijos, apskaitos numeracijos nedubliavimas, senų užsakymų nepakeitimas. Tik po šių patikrų svarstyti atskirą Stripe TEST bandymą. Jokio LIVE aktyvavimo.


Atšaukimo sąlygos turi atskirti sutartinį atšaukimą nuo teisės atsisakyti
nuotolinės sutarties. Taikytinas išimtis, išankstinius atskleidimus ir
galimą proporcingą mokestį reikia įvertinti pagal sandorio rūšį bei faktines
aplinkybes. Žr. Direktyvos 2011/83/ES 6, 9, 14 ir 16 straipsnius:
https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02011L0083-20260927.
Komercinio aktyvavimo sąlyga – operatorės sprendimas dėl 15/85 paskirstymo,
atšaukimo sumos apskaitos kvalifikavimas ir dokumentų datos peržiūra.

## Privalomos vartotojų teisės ir apskaitos patikra

| Situacija | Komercinio taikymo sąlyga |
| --- | --- |
| Vartotojas sudaro nuotolinę paslaugų sutartį su verslininku | Pagal Direktyvos 2011/83/ES 9 straipsnį įprastas atsisakymo terminas yra 14 dienų nuo paslaugų sutarties sudarymo. Teisės ir informavimo pareigos vertinamos atskirai nuomos bei platformos paslaugai. |
| Rezervacija konkrečioms datoms | Sutarta data savaime nesukuria išimties. 16 straipsnio l punkte išvardytos konkrečios kategorijos, pvz., automobilių nuoma ir su laisvalaikiu susijusios paslaugos. Įprastai daiktų ar įrankių nuomai nenumatyti bendros datos išimties. |
| Paslauga pradėta per atsisakymo terminą | Proporcingas atlygis svarstomas tik turint aiškų vartotojo prašymą pradėti paslaugą ir įrodymą, kad jis tinkamai informuotas. Suma priklauso nuo faktiškai suteiktos paslaugos. Visiškai atliktai paslaugai teisės praradimas turi atitikti 16 straipsnio a punkto sąlygas. |
| Nuomotojas privatus asmuo | Vartotojo teisės taikymas priklauso nuo faktinio šalių statuso. Atskirai vertinti pačios RentInOrbit paslaugą ir prieš rezervaciją informuoti apie nuomotojo statusą. |

Jei privaloma atsisakymo teisė taikoma arba statusas, informavimas, sutikimas ar
išimtis neįrodyti, netaikyti automatinio 75/50/0 % sutartinio refund ir
likučio paskirstymo. Teisinį atsisakymą tvarkyti atskirai nuo sutartinio
atšaukimo. Išsaugoti verslininko statusą, sutarties ir informavimo redakcijas,
sudarymo datą ir taikytiną prašymo bei sutikimo įrodymą.

Negrąžinamą sumą kvalifikuoti pagal jos ekonominę paskirtį. ESTT byloje
C-277/05 aptarti dėl viešbučio rezervacijos atšaukimo pasilikti rankpinigiai
buvo kompensacija. C-295/17 ir C-43/19 ankstyvo sutarties nutraukimo mokėjimai
konkrečiomis aplinkybėmis laikyti atlygiu už paslaugą. Vien laukelio pavadinimas,
procentas ar mokėjimo sulaikymas kvalifikacijos nenulemia.

Apskaitos priėmimui patvirtinti nuomos likučio ir atskiro platformos komisinio
kvalifikaciją, apmokestinimą, pajamų pripažinimo momentą, dokumento rūšį ir
kas jį išrašo. Platforma dokumentuoja tik savo komisinį, nuomotojo dalis
apskaitoma atskirai. VMI nurodo, kad 30 % sąnaudų būdas leidžia nepildyti
žurnalo išlaidų skilčių. Tai neišsprendžia negrąžintos sumos kvalifikacijos.

Šaltiniai:
- https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02011L0083-20260927
- https://curia.europa.eu/juris/showPdf.jsf?docid=62752&doclang=EN
- https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62017CJ0295
- https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62019CJ0043
- https://www.vmi.lt/evmi/lt/buhalterin%C4%97s-apskaitos-tvarkymas3
