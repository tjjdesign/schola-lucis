package com.tjjdesign.scholalucis

import java.io.File
import java.time.DayOfWeek
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class LiturgicalCalendarTest {
    private fun day(date: String) = LocalDate.parse(date).let { d -> LiturgicalCalendar.year(d.year).filter { it.date == d } }
    private fun on(date: String) = day(date).map { it.key }
    private fun seasonal(date: String) = day(date).map { it.key + it.season }
    private val catalog by lazy { Catalog.parse(File("src/main/assets/chant/catalog.json").readBytes()) }
    private val library by lazy { ChantLibrary { File("src/main/assets/$it").readBytes() } }
    private fun nothingChosen() = ChosenOrdinary(File.createTempFile("ordinary", ".txt").apply { deleteOnExit() })

    @Test fun easterDates() {
        mapOf(1962 to "1962-04-22", 2008 to "2008-03-23", 2024 to "2024-03-31", 2026 to "2026-04-05", 2027 to "2027-03-28", 2038 to "2038-04-25")
            .forEach { (year, date) -> assertEquals(LocalDate.parse(date), LiturgicalCalendar.easter(year)) }
    }

    @Test fun movableDays2027() {
        assertEquals(listOf("Nat2"), on("2027-01-03"))
        assertEquals(listOf("Epi1"), on("2027-01-10"))
        assertEquals(listOf("7a"), on("2027-01-24"))
        assertEquals(listOf("5aw"), on("2027-02-10"))
        assertEquals(listOf("Asc"), on("2027-05-06"))
        assertEquals(listOf("CorpusChristi"), on("2027-05-27"))
        assertEquals(listOf("SCJ"), on("2027-06-04"))
        assertEquals(listOf("ChristusRex"), on("2027-10-31"))
        assertEquals(listOf("Adv1"), on("2027-11-28"))
        assertEquals(listOf("Pent24"), on("2027-11-21"))
        assertEquals(listOf("Dec25_1", "Dec25_2", "Dec25_3"), on("2027-12-25"))
    }

    @Test fun displacedFeastsMove() {
        // Holy Week 2024 took the Annunciation, which went to the Monday after Low Sunday
        assertEquals(listOf("Quad6"), on("2024-03-24"))
        assertEquals(listOf("Mar25Pasch"), seasonal("2024-04-08"))
        // both St Joseph and the Annunciation fell in Holy Week and Easter week in 2008
        assertEquals(listOf("Mar19Pasch"), seasonal("2008-03-31"))
        assertEquals(listOf("Mar25Pasch"), seasonal("2008-04-01"))
        // a Sunday of Lent keeps its Mass
        assertEquals(listOf("Quad5"), on("2023-03-26"))
        assertEquals(listOf("Mar19Quad"), seasonal("2023-03-20"))
        // Ascension on May 1
        assertEquals(listOf("Asc"), on("2008-05-01"))
        assertEquals(listOf("May1Pasch"), seasonal("2008-05-02"))
    }

    @Test fun sundaysAndFeasts() {
        assertEquals(listOf("Dec8"), on("2024-12-08"))        // the 2nd Sunday of Advent
        assertEquals(listOf("Nov2"), on("2025-11-03"))        // All Souls after a Sunday
        assertEquals(listOf("Nov9"), on("2025-11-09"))        // the Lateran takes a Sunday
        assertEquals(listOf("Sep14"), on("2025-09-14"))
        assertEquals(listOf("Pent7"), on("2027-07-04"))
        assertEquals(listOf("Pent10"), on("2027-07-25"))      // St James doesn't
        assertEquals(listOf("Aug15"), on("2027-08-15"))       // a 1st class feast does
        assertEquals(listOf("Nat1"), on("2027-12-26"))        // over St Stephen
        assertEquals(listOf("Feb24or25Quad"), seasonal("2028-02-25"))
        assertEquals(listOf("Epi1"), on("2030-01-13"))        // the Holy Family over the Baptism of the Lord
    }

    @Test fun sundaysLeftOverAfterEpiphany() {
        // Easter 2024 was early: Septuagesima cut off the 4th to 6th Sundays after Epiphany
        assertEquals(listOf("PentEpi5"), on("2024-11-10"))
        assertEquals(listOf("PentEpi6"), on("2024-11-17"))
        assertEquals(listOf("Pent24"), on("2024-11-24"))
        // a late Easter leaves 23, and the last displaces the 23rd
        assertEquals(listOf("Pent24"), on("2011-11-20"))
        assertEquals(listOf("Pent22"), on("2011-11-13"))
    }

    @Test fun opensToTodayOrTheNextMass() {
        assertEquals("SMchristmas", LiturgicalCalendar.current(LocalDate.parse("2027-01-02")).key)    // a Saturday
        assertEquals("NatOct", LiturgicalCalendar.current(LocalDate.parse("2026-12-30")).key)
        assertEquals("Epi", LiturgicalCalendar.current(LocalDate.parse("2027-01-05")).key)     // nothing of its own on the 5th
        assertEquals("Epi", LiturgicalCalendar.current(LocalDate.parse("2027-01-06")).key)
    }

    @Test fun sectionsRememberTheirSwitches() {
        val file = File.createTempFile("sections", ".txt").apply { delete() }
        val mass = catalog.masses.first { it.key == "Jan1" }.sections()
        fun ShownSections.titles() = mass.filter { this[it] }.map { it.title }
        assertEquals(listOf("Introit", "Gradual", "Alleluia", "Offertory", "Communion"), ShownSections(file).titles())
        ShownSections(file).apply { toggle(mass.first { it.key == "epistle" }); toggle(mass.first { it.key == "Alleluia" }) }
        assertEquals(listOf("Introit", "Epistle", "Gradual", "Offertory", "Communion"), ShownSections(file).titles())
        file.delete()
    }

    @Test fun everySundayHasAMassAndEveryMassHasChants() {
        for (year in 2020..2120) {
            val days = LiturgicalCalendar.year(year)
            var sunday = LocalDate.of(year, 1, 1)
            while (sunday.dayOfWeek != DayOfWeek.SUNDAY) sunday = sunday.plusDays(1)
            val dates = days.map { it.date }.toSet()
            while (sunday.year == year) { assertTrue(sunday in dates, "no Mass on $sunday"); sunday = sunday.plusWeeks(1) }
            for (day in days) {
                val mass = library.mass(day.key, day.season)
                assertTrue(mass.parts.isNotEmpty(), "no chants for ${day.key} on ${day.date}")
                // no Alleluia from Septuagesima to Easter, and no Gradual after Easter week
                val names = mass.parts.map { it.name }
                if (day.season == "Quad" && day.key != "Quad6s") assertTrue("Alleluia" !in names, "an Alleluia for ${mass.key} on ${day.date}")
                if (day.season == "Pasch" && !day.key.startsWith("Pasc0"))
                    assertTrue("Gradual" !in names, "a Gradual for ${mass.key} on ${day.date}")
            }
        }
        for (set in catalog.masses + catalog.kyriale) for (section in set.sections()) {
            assertTrue(section.title.isNotBlank(), "an untitled section in ${set.key}")
            assertTrue(library.rows(section).isNotEmpty(), "nothing under ${section.title} in ${set.key}")
        }
        for (reading in library.readings.values) assertEquals(reading.latin.size, reading.english.size)
        for (part in (catalog.masses + catalog.kyriale).flatMap { it.parts }) {
            if (part.chant == null) continue
            val lines = catalog.chants.getValue(part.chant)
            assertEquals(lines.sumOf { it[0] }.toLong(), File("src/main/assets/chant/${part.chant}.bin").length(), part.chant)
        }
    }

    @Test fun weekdaysAndLesserFeasts() {
        assertEquals(listOf("NatOct"), on("2026-12-31"))       // over St Silvester
        assertEquals(listOf("Jan14"), on("2027-01-14"))
        assertEquals(listOf("SMchristmas"), on("2025-01-11"))  // over St Hyginus's commemoration
        assertEquals(listOf("Jan11"), on("2027-01-11"))
        assertEquals(listOf("5ah"), on("2027-02-11"))          // Lent over Our Lady of Lourdes
        assertEquals(listOf("Quad1w"), on("2027-02-17"))
        assertEquals(listOf("Feb24or25"), on("2027-02-24"))    // St Matthias over the weekday
        assertEquals(listOf("Quad6m"), on("2027-03-22"))
        assertEquals(listOf("litaniis"), on("2027-05-03"))
        assertEquals(listOf("May4"), on("2027-05-04"))         // St Monica over the Rogation Day
        assertEquals(listOf("Pasc5w"), on("2027-05-05"))       // the vigil over St Pius V
        assertEquals(listOf("Jun23"), on("2027-06-23"))
        assertEquals(listOf("EmbWedSept", "EmbFriSept", "EmbSatSept"), listOf("2026-09-23", "2026-09-25", "2026-09-26").flatMap(::on))
        assertEquals(listOf("Sep21"), on("2022-09-21"))        // St Matthew over Ember Wednesday
        assertEquals(listOf("Adv3w", "Adv3f", "Adv3s"), listOf("2026-12-16", "2026-12-18", "2026-12-19").flatMap(::on))
        assertEquals(listOf("Feb27or28"), on("2028-02-28"))
        assertEquals(listOf("Aug7"), on("2027-08-07"))         // St Cajetan over Our Lady on Saturday
        assertEquals(listOf("SMpentecost"), on("2027-07-17"))
        assertEquals(listOf("SMadvent"), on("2026-12-12"))
        // the Sacred Heart on July 1 moves the Precious Blood past the Visitation
        assertEquals(listOf("Jul1"), on("2011-07-04"))
        assertEquals(listOf("Jul2"), on("2011-07-02"))
    }

    @Test fun chantsForTheSeason() {
        assertEquals("Feb2Quad", library.mass("Feb2", "Quad").key)
        assertEquals("Quad1m", library.mass("Quad1m", "Quad").key)
        assertEquals("Apr24Pasch", library.mass("Apr24", "Quad").key)     // the only one it has
        assertEquals("", LiturgicalCalendar.season(LocalDate.parse("2027-01-23")))
        assertEquals("Quad", LiturgicalCalendar.season(LocalDate.parse("2027-01-24")))
        assertEquals("Pasch", LiturgicalCalendar.season(LocalDate.parse("2027-05-22")))
        assertEquals("", LiturgicalCalendar.season(LocalDate.parse("2027-05-23")))
        assertEquals(LocalDate.parse("2027-02-24"), LiturgicalCalendar.nextDate("Feb24or25", LocalDate.parse("2026-12-30")))
        assertEquals(null, LiturgicalCalendar.nextDate("Pent24", LocalDate.parse("2026-12-30")))
    }

    @Test fun everyMassInTheListOpens() {
        val listed = catalog.index.flatMap { it.groups }.flatMap { it.entries }
        for (entry in listed) for (season in listOf("", "Quad", "Pasch")) assertTrue(library.mass(entry.key, season).parts.isNotEmpty())
        for (mass in catalog.masses) assertTrue(listed.any { mass.key.removeSuffix("Quad").removeSuffix("Pasch") == it.key }, "${mass.key} isn't listed")
        val dated = LiturgicalCalendar.year(2027) + LiturgicalCalendar.year(2028)
        for (day in dated) assertTrue(listed.any { it.key == day.key }, "${day.key} isn't listed")
        // the list's keys must be its own: Compose fails on a repeat
        for (group in catalog.index.flatMap { it.groups }) assertEquals(group.entries.size, group.entries.map { it.key }.toSet().size, group.title)
    }

    @Test fun sprinklingOnSundays() {
        fun first(key: String, date: String?) = library.asSung(library.mass(key), date?.let(LocalDate::parse), nothingChosen()).parts.first().name
        assertEquals("Asperges me", first("Adv1", "2026-11-29"))
        assertEquals("Vidi aquam", first("Pasc0", "2027-03-28"))
        assertEquals("Vidi aquam", first("Pent0", "2027-05-16"))
        assertEquals("Asperges me", first("Pent1", "2027-05-23"))
        assertEquals("Asperges me", first("Aug15", "2027-08-15"))
        assertEquals("Introit", first("Aug15", "2028-08-15"))
        assertEquals("Asperges me", first("PentEpi3", null))
        assertEquals("Introit", first("Jan14", null))
        assertTrue(first("Quad6", "2027-03-21") !in listOf("Asperges me", "Vidi aquam"))
    }

    @Test fun theChosenOrdinaryReplacesTheDays() {
        val file = File.createTempFile("ordinary", ".txt").apply { deleteOnExit() }
        ChosenOrdinary(file).apply { toggleMass("massII"); toggleMass("massIV"); toggleCredo("Credo III") }
        val chosen = ChosenOrdinary(file)      // as read back when the tool is opened again
        fun ordinary(key: String) = library.asSung(library.mass(key), null, chosen).parts
            .filter { it.group in ChosenOrdinary.OF_THE_MASS + "credo" }.map { it.name }
        assertEquals(listOf("Kyrie IV", "Gloria IV", "Credo III", "Sanctus IV", "Agnus IV", "Ite IV"), ordinary("Pent5"))
        assertEquals(listOf("Kyrie IV", "Credo III", "Sanctus IV", "Agnus IV", "Ite IV"), ordinary("Adv1"))       // still no Gloria
        assertEquals("Ite I", ordinary("Pasc0m").last())                       // the Easter week dismissal stays
        assertEquals(library.mass("Nov2").parts, library.asSung(library.mass("Nov2"), null, chosen).parts)
        chosen.toggleMass("massXVII")
        assertEquals(listOf("Kyrie XVII A", "Gloria XI", "Credo III", "Sanctus XVII", "Agnus XVII", "Ite XV"), ordinary("Pent5"))
        chosen.toggleMass("massXVII"); chosen.toggleCredo("Credo III")
        assertEquals(library.mass("Pent5").parts, library.asSung(library.mass("Pent5"), LocalDate.parse("2027-06-14"), chosen).parts)
        for (set in catalog.kyriale.filter { it.key.startsWith("mass") }) {
            val one = nothingChosen().apply { toggleMass(set.key) }
            for (part in library.asSung(library.mass("Pent5"), null, one).parts) assertTrue(part.chant != null || part.reading != null)
        }
    }

    @Test fun massesAreNamedByTheirIntroits() {
        assertEquals("Terribilis est", library.mass("dedicatio").introit)
        assertEquals("Requiem", library.mass("Nov2").introit)
        assertEquals("Cibavit", library.mass("votiveSES").introit)
        val unnamed = catalog.masses.filter { it.introit.isBlank() }.map { it.key }
        assertEquals(setOf("Quad6f", "Quad6s"), unnamed.toSet())
    }

    @Test fun theKyrialeButtonsNumber() {
        val chosen = nothingChosen()
        fun number(key: String) = library.kyrialeNumber(library.mass(key), chosen)
        val keys = listOf("NatOct", "Jul25", "Pent5", "Adv1", "Pasc2", "Quad1m", "Nov2", "Quad6f")
        assertEquals(listOf("II", "IV", "XI", "XVII", "I", "XVIII", "", ""), keys.map(::number))
        chosen.toggleMass("massXII")
        assertEquals(listOf("XII", "XII", "XII", "XII", "XII", "XII", "", ""), keys.map(::number))
        chosen.toggleMass("massXII")
        assertEquals("IV", number("Jul25"))
        for (set in catalog.kyriale.filter { it.key.startsWith("mass") }) {
            chosen.toggleMass(set.key)
            assertEquals(set.key, "mass" + number("Pent5"))
        }
    }
}
