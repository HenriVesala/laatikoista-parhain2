# Laatikoista parhain II

Joulupöydän suurin taistelu jatkuu – nyt kolmiulotteisena. Jatko-osa pelille
[laatikoista-parhain](https://github.com/HenriVesala/laatikoista-parhain).

Laatikkoruoat taistelevat 2.5D-taistelupelissä (three.js + Web Audio + TypeScript + Vite).

## Käynnistys

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # tuotantoversio dist/-kansioon (npm run preview näyttää sen)
```

## Pelattavaa

- **Joululaatikko-cup (yksinpeli):** ensin peruslaatikot Lanttu, Peruna ja Porkkana (paitsi oma laatikko), sitten pomo
  Rusinaruhtinas Maksalaatikko ja finaalissa Bataattilaatikko, joka haastaa Maksan kukistajan. Cupin voittaja saa pysyvän
  tonttulakin. Voitetut haastajat ja pomo avautuvat pelattaviksi (tallentuu selaimeen). Häviön jälkeen voi yrittää uudelleen,
  ja salaisen haastajan voi ohittaa.
- **Salaiset haastajat** ilmestyvät cupiin seuraavaksi otteluksi, kerran pelikertaa kohden:
  Kaalilaatikko, kun voitat erän alle 10 %:n vahingoilla, Liha-perunasoselaatikko, kun tyrmäät
  vastustajan erikoisiskulla, Makaronilaatikko, kun voitat kolme ottelua putkeen häviämättä erää,
  Punajuurilaatikko, kun teet 6 osuman sarjan, Silakkalaatikko, kun torjut 10 iskua yhdessä ottelussa, ja Janssonin laatikko
  (kiusaaja), kun häviät ottelun ensimmäisen erän mutta voitat ottelun.
- **Laatikoista parhain -cup** avautuu päävalikkoon, kun kaikki laatikot on avattu: kaikki muut kymmenen laatikkoa
  peräkkäin, lopussa Maksa ja Bataatti. Voittaja saa pysyvän kruunun (kruunu korvaa tonttulakin).
- **Kaksinpeli** samalla näppäimistöllä tai kahdella peliohjaimella, areenan valinta.
- **Yksitoista laatikkoa**, jokaisella oma vuoka, patakintaat, koriste ja kaksi erikoisiskua. Pääisku vaatii täyden
  Joulumielen ja tehdään puolustus + erikois (↓ + C), erikoislyönti (pelkkä erikois) vie kolmanneksen Joulumielestä:

  | Laatikko | Erikoisisku (täysi Joulumieli) | Erikoislyönti (⅓ Joulumieltä) |
  |---|---|---|
  | Lanttu | Lanttumaanjäristys – jysähdys ja shokkiaallot | Lanttumoukari – hidas yläisku, kuivattaa torjujan |
  | Peruna | Imelletty rynnäkkö – panssaroitu syöksy, sinkoaa kauas | Imelletty kuori – vastaisku |
  | Porkkana | Salamaryntäys – neljä ohitusta vastustajan läpi | Vipinävaihto – nopea lyönti, vaihtaa paikat |
  | Bataatti | Tähtiloikka – ilmassa: tainnuttava päällehyppy | Tulinen bataatti |
  | Makaroni | Makaronimyrsky | Ketsuppisuihku – vie Joulumieltä |
  | Liha-peruna | Soseläjäys – liimaa hitaaksi | Kauhannosto – pudottaa hyppääjät |
  | Kaali | Kaalipilvi – katku kalvaa | Hauduttelu – palauttaa kestävyyttä |
  | Punajuuri | Punaliemi – värjää: +30 % vahinkoa 5 s | Juurikoukku – nykäisee vastustajan eteen |
  | Silakka | Silakkaparvi – kaloja eri korkeuksilla | Suolasuihku – kuivattaa Mehevyyden |
  | Jansson | Ruokarahat tänne! – nappaus, vie Joulumielen ja Mehevyyttä | Härnäys – kiusattu ei palaudu eikä torju kunnolla |
  | Maksa | Rusinasade | Puolukka-ansa – hillolätäkkö lattialle |

- **Kolme areenaa:** Joulupöytä (himmeli, kynttilät, kinkku, piparkakkutalo, lumisade ikkunan takana),
  Uunin uumenissa (hehkuvat vastukset, kiertoilmapuhallin, leivinpaperi) ja Lumipiha (revontulet,
  lumilyhdyt, punainen tupa, lumiukko).
- **Mekaniikka:** kevyt lyönti vuorotellen kummallakin kintaalla, raskas tuplanyrkki, torjunta,
  torjumaton päällehyppy (korkeampi hyppy = kovempi isku), Mehevyys (stamina) ja Joulumieli (erikoismittari),
  osumasarjat, lässähtävä puolustus, kaksi voitettua erää per ottelu.

## Ohjaus

| | Yksinpeli | Kaksinpeli P1 | Kaksinpeli P2 |
|---|---|---|---|
| Liiku | ← → / A D | A D | ← → |
| Hyppää | ↑ / W | W | ↑ |
| Puolusta | ↓ / S / Välilyönti | S | ↓ |
| Kevyt lyönti | Z / F / J | F | , (K) |
| Raskas / päällehyppy ilmassa | X / G / K | G | . (L) |
| Erikoislyönti | C / H / L | H | - (Ö) |
| Erikoisisku (täysi Joulumieli) | ↓ + C | S + H | ↓ + - |
| Tauko | Esc / P | | |

Peliohjain: tikku/ristiohjain, A hyppy, X kevyt, Y raskas, B erikois, olkanapit puolustus.

## Musiikki

Kaikki musiikki syntetisoidaan selaimessa omalla lookahead-sekvensserillä (`src/audio/`). Sylvian joululaulun
nuottidata on edellisen version Strudel-toteutuksesta (`tummaSylvia.js`, `sylviaBattle.js`), ja pieni
minikielen jäsennin (`notation.ts`) lukee sen sellaisenaan (`b3@1.5 e4@1 …`, `[e2,g2,b2]@6`).

| Kappale | Missä |
|---|---|
| Sylvian joululaulu – soittorasia ja jouset | valikot |
| Sylvia Battle – trance 140 BPM | Joulupöytä ja Lumipiha |
| Sylvia-humppa | Uunin uumenissa |
| Kulkuset g-mollissa, metallina | pomotaistelu |
| Voittofanfaari ja häviöjingle | ottelun lopussa |

Lisäksi proseduraaliset ääniefektit (märät läiskähdykset, vuoan kilahdus, munakellon pling) ja valinnainen
suomenkielinen kuuluttaja selaimen puhesynteesillä, jos laitteessa on suomenkielinen ääni.

## Rakenne

```
src/core/     syöte (näppäimistö + peliohjaimet), laatutasot, tallennus, URL-parametrit
src/game/     hahmot, taistelijan tilakone, ottelu (osumat, ammukset, erät), tekoäly – ei three.js-riippuvuuksia
src/render/   renderöijä ja kamera-ajo, laatikkomalli ja animaatiot, hiukkaset, areenat
src/audio/    äänimoottori ja soittimet, nuottijäsennin, kappaleet, sekvensseri, efektit
src/ui/       HUD ja DOM-apurit
src/app.ts    ruudut ja pelin kulku
```

Rakentamisessa hyödynnettiin [threejs-skills](https://github.com/joonsp/threejs-skills)-repon menetelmiä:
laatutasot (`?q=low|med|high`, ohjelmistorenderöinnissä automaattisesti matala), kiinteä valomäärä,
proseduraaliset tekstuurit, instanssoitu metsä ja kuvakaappausharness (`scripts/shot.mjs`).

## Testaus

```bash
# kuvakaappaukset + tila JSONina (vaatii Playwrightin Chromiumin)
node scripts/shot.mjs --port 5201 --out shots "scene=fight&p1=lanttu&p2=maksa&arena=piha&cpu2=1&mute=1"
```

URL-parametrit: `scene=title|select|fight|ending|howto|settings`, `p1`, `p2`, `arena=poyta|uuni|piha`,
`cpu2=1` (molemmat tekoälyä), `q=low|med|high`, `mute=1`, `unlock=all`.

`python3 scripts/check-stats.py` tarkistaa tilastosäännöt: jokaisella tilastolla on yksi ykkönen, kukaan ei johda
kahdessa, jokainen laatikko on jokaista toista selvästi parempi jossakin, haastajien tilastot vaihtelevat enemmän
kuin aloituslaatikoiden, ja Maksalaatikko on kaikessa selvästi keskiarvon yläpuolella olematta missään paras.

Selaimen konsolissa `__game.state()` näyttää tilan, ja `__game.sim('lanttu','maksa',3,3)` ajaa kokonaisen
tekoälyottelun ilman grafiikkaa ja palauttaa tilastot.
