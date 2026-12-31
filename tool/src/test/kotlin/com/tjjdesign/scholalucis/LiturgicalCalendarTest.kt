package com.tjjdesign.scholalucis

import java.io.File
import java.time.DayOfWeek
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class LiturgicalCalendarTest {
    private fun on(date: String) = LocalDate.parse(date).let { d -> LiturgicalCalendar.year(d.year).filter { it.date == d }.map { it.key } }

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
        assertEquals(listOf("Mar25Pasch"), on("2024-04-08"))
        // both St Joseph and the Annunciation fell in Holy Week and Easter week in 2008
        assertEquals(listOf("Mar19Pasch"), on("2008-03-31"))
        assertEquals(listOf("Mar25Pasch"), on("2008-04-01"))
        // a Sunday of Lent keeps its Mass
        assertEquals(listOf("Quad5"), on("2023-03-26"))
        assertEquals(listOf("Mar19Quad"), on("2023-03-20"))
        // Ascension on May 1
        assertEquals(listOf("Asc"), on("2008-05-01"))
        assertEquals(listOf("May1Pasch"), on("2008-05-02"))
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
        assertEquals(listOf("Feb24or25Quad"), on("2028-02-25"))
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
        assertEquals("Nat2", LiturgicalCalendar.current(LocalDate.parse("2027-01-02")).key)
        assertEquals("Jan1", LiturgicalCalendar.current(LocalDate.parse("2026-12-30")).key)
        assertEquals("Epi", LiturgicalCalendar.current(LocalDate.parse("2027-01-06")).key)
    }

    @Test fun sectionsRememberTheirSwitches() {
        val file = File.createTempFile("sections", ".txt").apply { delete() }
        val mass = Catalog.parse(File("src/main/assets/chant/catalog.json").readBytes()).masses.first { it.key == "Jan1" }.sections()
        fun ShownSections.titles() = mass.filter { this[it] }.map { it.title }
        assertEquals(listOf("Introit", "Gradual", "Alleluia", "Offertory", "Communion"), ShownSections(file).titles())
        ShownSections(file).apply { toggle(mass.first { it.key == "epistle" }); toggle(mass.first { it.key == "Alleluia" }) }
        assertEquals(listOf("Introit", "Epistle", "Gradual", "Offertory", "Communion"), ShownSections(file).titles())
        file.delete()
    }

    @Test fun everySundayHasAMassAndEveryMassHasChants() {
        val catalog = Catalog.parse(File("src/main/assets/chant/catalog.json").readBytes())
        val masses = catalog.masses.associateBy { it.key }
        for (year in 2020..2120) {
            val days = LiturgicalCalendar.year(year)
            var sunday = LocalDate.of(year, 1, 1)
            while (sunday.dayOfWeek != DayOfWeek.SUNDAY) sunday = sunday.plusDays(1)
            val dates = days.map { it.date }.toSet()
            while (sunday.year == year) { assertTrue(sunday in dates, "no Mass on $sunday"); sunday = sunday.plusWeeks(1) }
            for (day in days) assertTrue(masses[day.key]?.parts?.isNotEmpty() == true, "no chants for ${day.key} on ${day.date}")
        }
        val library = ChantLibrary { File("src/main/assets/$it").readBytes() }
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
}
