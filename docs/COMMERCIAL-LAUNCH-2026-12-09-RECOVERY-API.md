# 2026-12-09. Produkcinis slaptažodžio atkūrimo API

- Pataisa e28a9e680387564fc13c8f2ccc6a5dbf77a6dfbf įdiegta uždaroje produkcijoje. Railway 41adf692-2302-47a6-a157-6a16b19d32ab SUCCESS. Pakeistas tik programos commit.
- Įprastas atkūrimas uždarame produkcijos Railway domene pasiekiamas be kvietimo. Leidžiamas tik to paties origin JSON prašymas. Kvietimų ir mokėjimų vartai kitiems maršrutams lieka galioti. Laiške stadijai parenkamas fiksuotas uždaros produkcijos origin. Nauja prieigos regresija PASS. Produkcijoje /healthz, /password-reset ir /password-reset/complete HTTP 200, /api/listings be sesijos HTTP 403.
- Viena reali savitarnos užklausa įgaliotos paskyros atkūrimui gavo HTTP 202. Atsakymas sąmoningai neatskleidžia paskyros būsenos. Patvirtinto naujo laiško gavimo įrodymo dar nėra. Paskyra nekeista, ankstesnė laiškų eilė nepaleista. Asmens duomenys ir žetonas neregistruojami.
- Komercinis aktyvavimas NO-GO. Uždaro atkūrimo maršruto prieiga patvirtinta, realus pristatymas ir viešas atkūrimo ciklas dar nepatvirtinti. Jokių domenų, finansinių vartų ar sąskaitų nustatymų pakeitimų.
