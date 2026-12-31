# Schola Lucis

Gregorian chant for the Mass, on the [Light Phone III](https://www.thelightphone.com).

Open it and you have today's Mass from the 1962 Roman Missal: the chants in square notation, large enough to sing from, with the readings and the ordinary there when you want them. Everything is on the phone, so it works without a connection.

<p>
  <img src="docs/screenshots/home.png" width="270" alt="Today's Mass, opening with the Introit Puer natus est in white notation on black">
  <img src="docs/screenshots/light.png" width="270" alt="The same page in the light theme, in black on white">
  <img src="docs/screenshots/coming-up.png" width="270" alt="A list of the Masses coming up, with their dates and Introits">
</p>

## What's in it

- **The propers** of every Mass in the 1962 Missal: of the Time, of the Saints, and the Votive Masses
- **The Kyriale**: Masses I to XVIII, the Requiem, and Credos I to VI
- **The readings**, in Latin and English
- **What belongs to particular days**: sequences, the Asperges and Vidi aquam, and the chants of Holy Week and Corpus Christi
- **The calendar**, by the 1960 rubrics, which finds the Mass for each day

## Install it

You need a Light Phone III with LightOS 610 or later, a computer and a USB cable. Schola Lucis hasn't been reviewed or signed by Light, so it's installed by hand.

1. Download `schola-lucis-1.0.0.apk` from the [latest release](https://github.com/tjjdesign/schola-lucis/releases/latest), and [`light_debug_signing_key.txt`](docs/sideloading/light_debug_signing_key.txt).
2. Turn on developer mode for your phone in [Light's dashboard](https://dashboard.thelightphone.com).
3. Plug the phone into your computer. On the phone, open **Settings > Developer > Tool Manager**.
4. On your computer, open the `.local` address the phone shows, and enter the pairing code.
5. Under **Developer > Developer Keys**, add `light_debug_signing_key.txt`.
6. Under **Developer > Upload Tools**, add the APK. It appears in your Toolbox a minute or two later.

If an upload doesn't seem to do anything, drag the file onto the page instead of using the button. The key has to be there before the APK: the phone discards an APK it doesn't accept, without a message.

> [!NOTE]
> That key is the public development key that comes with Light's SDK. While it's on your phone, the phone accepts any tool signed with it. You can delete it from Developer Keys after installing, and add it again to update.

## Guide

### Today's Mass

Schola Lucis opens on the Mass for today. If today has none of its own, it opens on the next one that does. Scroll to sing.

The switch beside each section shows or hides it. The propers start shown; the readings and the ordinary start hidden. Your choices are remembered, and apply to every Mass.

The sun or moon in the corner changes between the dark and light themes.

<p>
  <img src="docs/screenshots/kyrie.png" width="270" alt="A Mass with the Asperges and Introit hidden and Kyrie IV shown">
  <img src="docs/screenshots/reading.png" width="270" alt="The lesson of the Epiphany in Latin, with the English below it">
  <img src="docs/screenshots/asperges.png" width="270" alt="The Asperges me before a Sunday Mass">
</p>

On Sundays the Asperges comes before the Introit, or the Vidi aquam from Easter to Pentecost.

### Finding another Mass

Press **Masses**. The sections open and close:

- **Coming up**: the next 30 days
- **Proper of the Time**: by season
- **Proper of the Saints**: by month
- **Votive Masses**: by purpose, with weddings and the dead

Under each Mass is its date, then the opening words of its Introit in italics.

<p>
  <img src="docs/screenshots/masses.png" width="270" alt="The four sections of the Masses list, closed">
  <img src="docs/screenshots/saints.png" width="270" alt="The Proper of the Saints, open at January">
</p>

### Choosing the Kyriale and Credo

The **Kyriale** button says which Mass of the Kyriale is being sung. It starts with the one the Gradual suggests for the day. Press it to see the list, with the current one underlined, and press another to switch. **Credo** works the same way, and is there only when the Mass has a Credo.

Your choice is for that Mass alone. It goes back to the day's own on the next day, or when the app closes.

<p>
  <img src="docs/screenshots/kyriale.png" width="270" alt="The Kyriale list with Mass IV underlined">
  <img src="docs/screenshots/credo.png" width="270" alt="The six Credos with Credo III underlined">
</p>

## Good to know

- The readings are the text of the Vulgate and the Douay-Rheims Bible. They don't have the Missal's own openings, such as *In illo tempore*, or its small changes of wording.
- Two Masses kept only in some places, May 24 and December 18, have chants but no readings.
- The prayers of the Mass (collects, secrets, prefaces and so on) aren't included.

If you find a mistake in a chant, a reading or the calendar, please [open an issue](https://github.com/tjjdesign/schola-lucis/issues).

## Build it yourself

You need JDK 21 and the Android SDK.

    ./gradlew :tool:testDebugUnitTest
    ./gradlew :tool:assembleRelease

The APK is written to `tool/build/outputs/apk/release/`. The app is in [`tool`](tool/src/main/kotlin/com/tjjdesign/scholalucis), and [`render`](render/README.md) makes the chant images and readings. The rest of this repository is the [Light SDK](https://github.com/lightphone/light-sdk), which has [its own documentation](docs).

## Thanks

Schola Lucis was created by Thomas James in 2026. It relies on the work of others, listed with their terms in [CREDITS.md](CREDITS.md):

- [jgabc](https://github.com/bbloomf/jgabc) by Benjamin Bloomfield, for the chants, readings and Bible texts
- [Exsurge](https://github.com/bbloomf/exsurge) by Fr. Matthew Spencer, OSJ, and Benjamin Bloomfield, which engraves the notation
- [Divinum Officium](https://github.com/DivinumOfficium/divinum-officium), used to check the calendar and readings
- [Project Gutenberg](https://www.gutenberg.org), for a few verses of the Douay-Rheims
- [The Light Phone](https://www.thelightphone.com), for the phone and the [Light SDK](https://github.com/lightphone/light-sdk)

Schola Lucis is an independent project, not made or endorsed by Light.
