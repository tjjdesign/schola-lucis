# Building the chants

Schola Lucis shows images of chant and the text of the readings, for the 1962 Missal. This folder makes them; the
results are in `tool/src/main/assets/chant/`, so it's only needed to change what's shown.

    git clone https://github.com/bbloomf/jgabc
    git clone https://github.com/bbloomf/exsurge
    npm install
    node build-chants.js --jgabc <path to jgabc> --exsurge <path to exsurge>

- `masses.js`: the Masses of the Missal, in the order and groups the app lists them
- `build-chants.js`: the chants of each, and what comes where. With `--keep 1` it draws only chants that aren't there yet
- `readings.js`: the readings, with the places jgabc's list differs from the 1962 Missal
- `ordinary.js`: which Mass of the Kyriale goes with a day, and when there's a Gloria, Credo and Ite
- `render-mass.js`, `gabc-prep.js`, `gloria-patri.js`: engraving

The chants, the Vulgate and the Douay-Rheims come from jgabc (public domain), and Exsurge (MIT) engraves them.
A few English verses jgabc lacks are from Project Gutenberg's Douay-Rheims. The calendar and the readings were checked
against Divinum Officium (MIT); nothing of it is included.
The readings are the Bible's text, without the Missal's own openings and small changes of wording.
