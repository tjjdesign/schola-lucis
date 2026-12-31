package com.tjjdesign.scholalucis

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** A Mass on its day. [key] names it in the catalog, with "Quad" or "Pasch" added where a feast's chants change by season. */
data class MassDay(val date: LocalDate, val key: String)

/**
 * The 1962 calendar, for the days Schola Lucis has chants for: Sundays, the greater days of the seasons, and
 * feasts of the 1st and 2nd class. Precedence follows the 1960 rubrics.
 */
object LiturgicalCalendar {

    /** Lower wins the day. */
    private enum class Rank {
        /** Nothing displaces these: Christmas, Epiphany, Holy Week, Easter and Pentecost and their octaves... */
        Supreme,

        /** The Immaculate Conception, which alone takes a Sunday of Advent. */
        ImmaculateConception,

        /** Sundays of Advent, Lent and Passiontide, Low Sunday, and Ash Wednesday. */
        FirstClassSunday,

        /** Moves to the next free day when it's displaced. */
        FirstClassFeast,

        /** Takes the place of an ordinary Sunday. */
        SecondClassFeastOfTheLord,
        SecondClassSunday,
        SecondClassFeast,
    }

    private class Entry(val date: LocalDate, val key: String, val rank: Rank)

    /** Meeus's algorithm for the Gregorian calendar. */
    fun easter(year: Int): LocalDate {
        val a = year % 19
        val b = year / 100
        val c = year % 100
        val d = (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30
        val e = (32 + 2 * (b % 4) + 2 * (c / 4) - d - c % 4) % 7
        val f = d + e - 7 * ((a + 11 * d + 22 * e) / 451) + 114
        return LocalDate.of(year, f / 31, f % 31 + 1)
    }

    private fun LocalDate.sundayOnOrBefore(): LocalDate = minusDays((dayOfWeek.value % 7).toLong())
    private fun LocalDate.sundayAfter(): LocalDate = plusDays(7L - dayOfWeek.value % 7)

    /** Every Mass from January 1 to December 31, in order. Christmas has three on one day. */
    fun year(year: Int): List<MassDay> {
        val easter = easter(year)
        val septuagesima = easter.minusWeeks(9)
        val pentecost = easter.plusWeeks(7)
        val christmas = LocalDate.of(year, 12, 25)
        val advent = christmas.minusDays(1).sundayOnOrBefore().minusWeeks(3)
        val epiphany = LocalDate.of(year, 1, 6)
        val entries = mutableListOf<Entry>()
        fun add(date: LocalDate, key: String, rank: Rank) { entries += Entry(date, key, rank) }
        fun fixed(month: Int, day: Int, key: String, rank: Rank) = add(LocalDate.of(year, month, day), key, rank)

        // Christmastide and the Sundays after Epiphany
        fixed(1, 1, "Jan1", Rank.Supreme)
        // The Holy Name: the Sunday from January 2 to 5, or else January 2
        val holyName = epiphany.minusDays(1).sundayOnOrBefore().takeIf { it.dayOfMonth in 2..5 && it.year == year }
        add(holyName ?: LocalDate.of(year, 1, 2), "Nat2", Rank.SecondClassFeastOfTheLord)
        add(epiphany, "Epi", Rank.Supreme)
        val holyFamily = epiphany.sundayAfter()
        var sunday = holyFamily
        for (n in 1..6) {
            if (sunday >= septuagesima) break
            add(sunday, "Epi$n", if (n == 1) Rank.SecondClassFeastOfTheLord else Rank.SecondClassSunday)
            sunday = sunday.plusWeeks(1)
        }

        // Septuagesima to Holy Week
        listOf("7a", "6a", "5a").forEachIndexed { i, key -> add(septuagesima.plusWeeks(i.toLong()), key, Rank.SecondClassSunday) }
        add(easter.minusDays(46), "5aw", Rank.FirstClassSunday)
        for (n in 1..5) add(easter.minusWeeks(7L - n), "Quad$n", Rank.FirstClassSunday)
        add(easter.minusDays(7), "Quad6", Rank.Supreme)
        add(easter.minusDays(3), "Quad6h", Rank.Supreme)
        add(easter.minusDays(2), "Quad6f", Rank.Supreme)
        add(easter.minusDays(1), "Quad6s", Rank.Supreme)

        // Easter to the Sacred Heart
        listOf("", "m", "t", "w", "h", "f", "s").forEachIndexed { i, day ->
            add(easter.plusDays(i.toLong()), "Pasc0$day", Rank.Supreme)
            add(pentecost.plusDays(i.toLong()), "Pent0$day", Rank.Supreme)
        }
        add(easter.plusWeeks(1), "Pasc1", Rank.FirstClassSunday)
        for (n in 2..6) add(easter.plusWeeks(n.toLong()), "Pasc$n", Rank.SecondClassSunday)
        add(easter.plusDays(39), "Asc", Rank.Supreme)
        add(pentecost.minusDays(1), "Pasc6s", Rank.Supreme)
        add(pentecost.plusWeeks(1), "Pent1", Rank.Supreme)
        add(pentecost.plusDays(11), "CorpusChristi", Rank.Supreme)
        add(pentecost.plusDays(19), "SCJ", Rank.Supreme)

        // Sundays after Pentecost. The 24th is always the last; the Sundays that Septuagesima cut off after
        // Epiphany fill any gap before it, and in a short year the last replaces the 23rd.
        val count = ChronoUnit.WEEKS.between(pentecost, advent).toInt() - 1
        for (n in 2..count) {
            val key = when {
                n == count -> "Pent24"
                n <= 23 -> "Pent$n"
                else -> "PentEpi${7 - (count - n)}"
            }
            add(pentecost.plusWeeks(n.toLong()), key, Rank.SecondClassSunday)
        }
        add(LocalDate.of(year, 10, 31).sundayOnOrBefore(), "ChristusRex", Rank.Supreme)

        // Advent and Christmas
        for (n in 1..4) add(advent.plusWeeks(n - 1L), "Adv$n", Rank.FirstClassSunday)
        fixed(12, 24, "Dec24", Rank.Supreme)
        for (n in 1..3) add(christmas, "Dec25_$n", Rank.Supreme)
        christmas.sundayAfter().takeIf { it.year == year }?.let { add(it, "Nat1", Rank.SecondClassSunday) }

        // Fixed feasts
        val saintMatthias = if (easter.isLeapYear) 25 else 24
        fixed(2, saintMatthias, "Feb24or25", Rank.SecondClassFeast)
        fixed(12, 8, "Dec8", Rank.ImmaculateConception)
        // All Souls gives way to a Sunday
        LocalDate.of(year, 11, 2).let { add(if (it.dayOfWeek == DayOfWeek.SUNDAY) it.plusDays(1) else it, "Nov2", Rank.FirstClassFeast) }
        for (key in FIRST_CLASS) fixed(key.month, key.day, key.name, Rank.FirstClassFeast)
        for (key in OF_THE_LORD) fixed(key.month, key.day, key.name, Rank.SecondClassFeastOfTheLord)
        for (key in SECOND_CLASS) fixed(key.month, key.day, key.name, Rank.SecondClassFeast)

        // One Mass to a day, the highest; displaced feasts of the 1st class wait for the next free day
        val days = sortedMapOf<LocalDate, MutableList<Entry>>()
        // no feast falls from Palm Sunday to Low Sunday, including the days of Holy Week that have no Mass here
        val holyDays = easter.minusWeeks(1)..easter.plusWeeks(1)
        for (entry in entries.sortedBy { it.rank }) {     // stable, so each rank stays in calendar order
            val feast = entry.rank == Rank.FirstClassFeast
            when {
                days[entry.date] == null && !(feast && entry.date in holyDays) -> days[entry.date] = mutableListOf(entry)
                entry.key.startsWith("Dec25_") -> days.getValue(entry.date).add(entry)
                feast -> {
                    var date = entry.date.plusDays(1)
                    while (days[date] != null || date in holyDays) date = date.plusDays(1)
                    days[date] = mutableListOf(entry)
                }
            }
        }
        return days.flatMap { (date, list) -> list.map { MassDay(date, it.key + seasonSuffix(it.key, date, septuagesima, easter)) } }
    }

    private fun seasonSuffix(key: String, date: LocalDate, septuagesima: LocalDate, easter: LocalDate): String {
        if (key !in CHANGES_BY_SEASON) return ""
        return when {
            date < septuagesima || date >= easter.plusWeeks(8) -> ""
            date < easter -> "Quad"
            else -> "Pasch"
        }
    }

    /** Masses from [from] on, for about a year. */
    fun from(from: LocalDate): List<MassDay> =
        (year(from.year) + year(from.year + 1)).filter { it.date >= from && it.date < from.plusYears(1) }

    /** What to open: today's Mass if it has one here, or else the next. */
    fun current(today: LocalDate): MassDay = from(today).first()

    private class Feast(val month: Int, val day: Int, val name: String)

    private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
    private fun feasts(keys: String) = keys.split(" ").map { Feast(MONTHS.indexOf(it.take(3)) + 1, it.drop(3).toInt(), it) }

    private val FIRST_CLASS = feasts("Mar19 Mar25 May1 Jun24 Jun29 Jul1 Aug15 Sep29 Nov1")
    private val OF_THE_LORD = feasts("Jan13 Feb2 Aug6 Sep14 Nov9")
    private val SECOND_CLASS = feasts(
        "Feb22 Apr25 May11 May31 Jul2 Jul25 Jul26 Aug10 Aug16 Aug22 Aug24 Sep8 Sep15 Sep21 " +
            "Oct7 Oct11 Oct18 Oct28 Nov30 Dec21 Dec26 Dec27 Dec28"
    )
    private val CHANGES_BY_SEASON = setOf("Feb2", "Feb22", "Feb24or25", "Mar19", "Mar25", "Apr25", "May1", "May11", "May31")
}
