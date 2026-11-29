# Atšauktos komercinės rezervacijos atsiskaitymas

Status: neaktyvuotas projektas. 13 punktas atviras. Jokio LIVE leidimo.

- Prieš bet kokį finansinį veiksmą patikrinti autentifikuotą atšaukimo teisę, išsaugotą sutarties redakciją, pradžios laiką, mokėjimo susiejimą ir ginčų sulaikymus.
- Vieną kartą užfiksuoti atšaukimo momentą, bruto sumą, grąžinimo sumą ir paskirstymą pagal commercial-cancellation-preview.js. Pakartojimas negali perskaičiuoti sumos pagal naują laiką.
- 100 %: išlaikyti esamą viso refund kelią; nėra komisinio dokumento ir išmokos.
- 75 %, 50 % ir 0 %: siūlomas 15/85 paskirstymas nuo negrąžintos sumos; Stripe kaštus dengia platforma. Galutinis operatorės patvirtinimas ir apskaitos bei vartotojų teisių peržiūra būtini.
- Nulinis refund nėra Stripe refund objektas; užfiksuoti sprendimą tik sutikrinus mokėjimą ir tai, kad nėra kito refund ar ginčo.
- Dalinio refund atveju patvirtinti tikslų Stripe refund ID, sumą, valiutą, Charge/PaymentIntent ir succeeded būseną. Nepakanka webhook kūno.
- Neatlaisvinti finansinio sulaikymo vien dėl atšaukimo. Atskirai tikrinti gavėjo susiejimą, išmokos teisėtumą, faktinį balansą ir visą susijusių pervedimų istoriją.
- Atskirai nuo fizinio grąžinimo kelio įgyvendinti atšaukimo komisinio dokumentą ir patvarią pervedimo komandą vienoje transakcijoje. Nekeisti pirminio mokėjimo binding ar istorinių dokumentų.
- Patvarūs komandų raktai, sumų digest, provider readback, webhook dedup, avarijos atkūrimas ir draudimas kurti naują raktą neaiškiai operacijai.
- Iki integruotos patikros palikti esamą SCT_FULL_REFUND_ONLY apsaugą. Šis dokumentas neįgyvendina finansinės funkcijos.

## Priėmimas
Izoliuota DB ir Stripe pakaitalai: visi keturi scenarijai, atšaukimo laiko ribos, pakartojimai, nepakankamas balansas, ginčas, išorinis refund, nutrūkimas prieš ir po kiekvienos provider operacijos, apskaitos numeracijos nedubliavimas, senų užsakymų nepakeitimas. Tik po šių patikrų svarstyti atskirą Stripe TEST bandymą. Jokio LIVE aktyvavimo.
