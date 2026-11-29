# RentInOrbit komercinio paleidimo registras

Darbo aplinka – `Piktoze/rentall` / `staging/v203` ir `nurturing-strength / staging / rentall`. Būsena 2026-11-29. Viešas atidarymas ir LIVE finansinės operacijos laukia operatorės leidimo.

| Nr. | Darbas | Būsena ir įrodymas |
| --- | --- | --- |
| 1 | Individualūs kvietimai | **Patvirtintas išdavimas ir atšaukimas staging.** Tas pats sintetinis kvietimas leido atverti `/api/config` (200), kai anoniminė užklausa gavo 401. Po atšaukimo tas pats kvietimas gavo 401. Railway diegimai `c12b16f2-234b-43f4-b1ca-d8269d275ce8` ir `a8a0194b-7219-481d-b7a4-e6df335d9a44` abu SUCCESS. |
| 2 | Registracijos laiškai | Laukia gavimo registracijos bandymui skirtoje pašto dėžutėje. Ankstesnis [rezervacijų pranešimų bandymas](evidence/2026-11-20-notification-delivery.json) neapima `listing_intake_welcome`. Reikalingas konkretaus registracijos laiško gavimo įrodymas. |
| 3 | Šifruotos komercinės kopijos atkūrimas | [Sintetinis DB ir nuotraukos atkūrimas](STAGING-RESET-EVIDENCE-2026-11-28.md) jau patvirtintas. Pataisyta atsisiuntimo komanda, kad priimtų `commercial-v1/bundles-v1/` objektus. Dabartinės `commercial-v1` kopijos atkūrimas į atskirą vietą dar nepatvirtintas. Atkūrimui naudoti atitinkamą privatų raktą už Railway ribų. |
| 4 | Privatumas ir duomenų tvarkymas | LT privatumo tekste pridėtas privatus skelbimų priėmimas, naudojami duomenys ir ištrynimo prašymo kanalas. Komercinei redakcijai lieka [Zoho DPA](ZOHO-DPA-USER-CHECK-2026-11-21.md), faktinių paslaugų sutarčių bei perdavimo pagrindų patvirtinimas ir kategorijų saugojimo tvarka. |
| 5 | Galutinis nuomotojo priėmimo ciklas | Ankstesnio TEST moderavimo įrodymas išsaugotas [perdavimo dokumente](LAUNCH-FINAL-HANDOFF-2026-11-22.md). Dabartiniam režimui lieka vienas ciklas su kvietimu, registracija, laišku, skelbimu, moderavimu ir prieigos atšaukimu. |
| 6 | Pirmieji realūs nuomotojai ir skelbimai | Paruošta priėmimo eiga žemiau. Pirmajam individualiam kvietimui reikia nuomotojo patvirtinto el. pašto adreso ir 2–5 punktų įrodymų. |
| 7 | Stripe LIVE platformos paskyra | **Platformos paskyros parengtis patvirtinta.** [2026-11-28 LIVE patikroje](STAGING-RESET-EVIDENCE-2026-11-28.md) įjungti charges ir payouts, aktualių reikalavimų nėra. Tai platformos paskyros būsena. |
| 8 | Stripe Connect tiekėjų registracija | Izoliuotas [autentifikuotas TEST bandymas](evidence/2026-11-21-sct-authenticated-onboarding.json) ir [privatus onboarding-only mechanizmas](ACTIVATION-REVIEW-2026-11-21.md) jau yra. Dabartinis skelbimų režimas ir onboarding-only yra atskiri. LIVE etapui reikia pirmojo nuomotojo ir jo paties pateikiamų Stripe tapatybės bei banko duomenų. |
| 9 | LIVE webhook | [Paskirčių ir įvykių planas](LIVE-WEBHOOK-AND-FIRST-SUPPLIER-REVIEW-2026-11-21.md) yra. Dabartiniame privačiame skelbimų režime endpointas nepriima LIVE įvykių. Patvirtinimui reikės paruošto gavėjo ir pasirašyto LIVE pristatymo įrodymo. |
| 10 | Komercinių rezervacijų ir mokėjimų aktyvavimas | [Aktyvavimo parengimas](ACTIVATION-REVIEW-2026-11-21.md) ir konfigūracijos vartai yra. Staging `/api/config` su sintetiniu kvietimu grąžino `stripeConfigured=false`, `demoPaymentsEnabled=false`, `paymentProvider=none`. Aktyvavimas laukia likusių įrodymų ir operatorės leidimo. |
| 11 | 85 % pervedimas po grąžinimo | [Stripe TEST įrodymas](evidence/2026-11-20-sct-real-test.json) patvirtina 85 € į nuomotojo Stripe balansą iš 100 € nuomos, 15 € komisinį ir platformos padengtą 3,40 € apdorojimo mokestį. LIVE pervedimas ir banko gavimas laukia leidžiamo komercinio bandymo. |
| 12 | Komerciniai apskaitos dokumentai | [SF ir kreditinių kontrolė](ACCOUNTING-APPROVAL-CHECKLIST-2026-11-21.md) bei paruošta RIO-2026 numeracija yra. Lieka faktinis apskaitos parengties patvirtinimas ir atskiras leidimas realiems dokumentams. Privataus nuomotojo ir įmonės derinys blokuojamas. 30 % sąnaudų būdas jau pasirinktas. |
| 13 | Nuomos, atšaukimo, žalos ir ginčų taisyklės | Esama komercinė redakcija apima keturias sritis ir 15/85 modelį. [Teisinės parengties kontrolėje](B4-LEGAL-READINESS-CHECKLIST.md) lieka redakcijos teisinė peržiūra prieš viešą paleidimą. |
| 14 | Galutinis komercinis priėmimas | Ankstesni atskiri TEST įrodymai išsaugoti. Galutiniam bandymui reikalinga aktyvuoti paruošta konfigūracija, priimtas nuomotojas, sutartys, mokėjimas, grąžinimas, komisinis ir pervedimas. LIVE finansinė dalis laukia operatorės leidimo. |
| 15 | Viešas paleidimas | Viešas atidarymas laukia užbaigtų priklausomybių ir aiškaus operatorės leidimo. |

## Pirmojo nuomotojo priėmimas

1. Užfiksuoti nuomotojo sutikimą gauti kvietimą ir jo el. pašto adresą. Railway staging `LISTING_INTAKE_SUPPLIER_ACCESS_HASHES_JSON` papildyti atskira adreso ir naujo atsitiktinio kodo SHA-256 pora, išsaugant kitus įrašus. Patikrinti, kad diegimas pasiekė SUCCESS.
2. Nuomotojui privačiai perduoti `https://rentinorbit.com/`, jam priskirtą el. paštą ir individualų prieigos kodą. Paskyros slaptažodį pasirenka pats nuomotojas. Kvietimo kodo nelaikyti GitHub ir nefiksuoti žurnaluose.
3. Nuomotojas registruojasi tuo pačiu adresu, patvirtina sąlygas, įkelia nuotraukas, užpildo skelbimą ir pateikia moderuoti. Administratorė patikrina priskirtą kategoriją, daikto aprašymą, kainą, būklę ir nuomotojo teisę jį siūlyti. Atmetimo priežastį pateikia nuomotojui taisymui.
4. Atšaukiant prieigą pašalinti tik to adreso įrašą ir po sėkmingo Railway diegimo patikrinti 401. Prieigos atšaukimas ir duomenų šalinimo prašymas tvarkomi atskirai.
