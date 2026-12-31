package com.tjjdesign.scholalucis

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** A Mass on its day. [key] names it in the catalog, and [season] picks its chants where they change: see [LiturgicalCalendar.season]. */
data class MassDay(val date: LocalDate, val key: String, val season: String = "")

/**
 * The 1962 calendar: every day with a Mass of its own. The weekdays left over repeat Sunday's, or have a votive Mass.
 * Precedence follows the 1960 rubrics.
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

        /** Ember days, vigils, and the days in the Octave of Christmas. */
        SecondClassDay,
        LentenWeekday,

        /** And the vigil of St Lawrence, which gives way to them. */
        ThirdClassFeast,
        RogationDay,
        SaturdayOfOurLady,
        Commemoration,
        Weekday,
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
        listOf("5ah", "5af", "5as").forEachIndexed { i, key -> add(easter.minusDays(45L - i), key, Rank.LentenWeekday) }
        for (n in 1..5) {
            val first = easter.minusWeeks(7L - n)
            add(first, "Quad$n", Rank.FirstClassSunday)
            "mtwhfs".forEachIndexed { i, day ->
                add(first.plusDays(i + 1L), "Quad$n$day", if (n == 1 && day in "wfs") Rank.SecondClassDay else Rank.LentenWeekday)
            }
        }
        add(easter.minusDays(7), "Quad6", Rank.Supreme)
        "mtwhfs".forEachIndexed { i, day -> add(easter.minusDays(6L - i), "Quad6$day", Rank.Supreme) }

        // Easter to the Sacred Heart
        listOf("", "m", "t", "w", "h", "f", "s").forEachIndexed { i, day ->
            add(easter.plusDays(i.toLong()), "Pasc0$day", Rank.Supreme)
            add(pentecost.plusDays(i.toLong()), "Pent0$day", Rank.Supreme)
        }
        add(easter.plusWeeks(1), "Pasc1", Rank.FirstClassSunday)
        for (n in 2..6) add(easter.plusWeeks(n.toLong()), "Pasc$n", Rank.SecondClassSunday)
        for (n in 36L..37L) add(easter.plusDays(n), "litaniis", Rank.RogationDay)
        add(easter.plusDays(38), "Pasc5w", Rank.SecondClassDay)
        add(easter.plusDays(39), "Asc", Rank.Supreme)
        add(pentecost.minusDays(1), "Pasc6s", Rank.Supreme)
        add(pentecost.plusWeeks(1), "Pent1", Rank.Supreme)
        for (n in 8L..13L) add(pentecost.plusDays(n), "Pent1w", Rank.Weekday)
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

        // The Ember days of September, Advent and Christmas
        val thirdOfSeptember = LocalDate.of(year, 9, 21).sundayOnOrBefore()
        add(thirdOfSeptember.plusDays(3), "EmbWedSept", Rank.SecondClassDay)
        add(thirdOfSeptember.plusDays(5), "EmbFriSept", Rank.SecondClassDay)
        add(thirdOfSeptember.plusDays(6), "EmbSatSept", Rank.SecondClassDay)
        for (n in 1..4) add(advent.plusWeeks(n - 1L), "Adv$n", Rank.FirstClassSunday)
        add(advent.plusDays(17), "Adv3w", Rank.SecondClassDay)
        add(advent.plusDays(19), "Adv3f", Rank.SecondClassDay)
        add(advent.plusDays(20), "Adv3s", Rank.SecondClassDay)
        fixed(12, 24, "Dec24", Rank.Supreme)
        for (n in 1..3) add(christmas, "Dec25_$n", Rank.Supreme)
        christmas.sundayAfter().takeIf { it.year == year }?.let { add(it, "Nat1", Rank.SecondClassSunday) }

        for (day in 29..31) fixed(12, day, "NatOct", Rank.SecondClassDay)

        // Fixed feasts. The last days of February move on by one in a leap year
        val leap = if (easter.isLeapYear) 1 else 0
        fixed(2, 24 + leap, "Feb24or25", Rank.SecondClassFeast)
        fixed(2, 27 + leap, "Feb27or28", Rank.ThirdClassFeast)
        fixed(12, 8, "Dec8", Rank.ImmaculateConception)
        // All Souls gives way to a Sunday
        LocalDate.of(year, 11, 2).let { add(if (it.dayOfWeek == DayOfWeek.SUNDAY) it.plusDays(1) else it, "Nov2", Rank.FirstClassFeast) }
        for (key in FIRST_CLASS) fixed(key.month, key.day, key.name, Rank.FirstClassFeast)
        for (key in OF_THE_LORD) fixed(key.month, key.day, key.name, Rank.SecondClassFeastOfTheLord)
        for (key in SECOND_CLASS) fixed(key.month, key.day, key.name, Rank.SecondClassFeast)
        for (key in VIGILS) fixed(key.month, key.day, key.name, Rank.SecondClassDay)
        for (key in THIRD_CLASS) fixed(key.month, key.day, key.name, Rank.ThirdClassFeast)
        for (key in COMMEMORATIONS) fixed(key.month, key.day, key.name, Rank.Commemoration)

        // Our Lady on Saturday, but for the last week of Advent
        var saturday = LocalDate.of(year, 1, 1).let { it.plusDays(6L - it.dayOfWeek.value % 7) }
        while (saturday.year == year) {
            if (saturday !in christmas.minusDays(8)..christmas) add(saturday, ourLadyOnSaturday(saturday, easter, advent), Rank.SaturdayOfOurLady)
            saturday = saturday.plusWeeks(1)
        }

        // One Mass to a day, the highest; displaced feasts of the 1st class wait for the next day free of
        // any other of the 1st or 2nd
        val greater = entries.filter { it.rank <= Rank.SecondClassDay }.map { it.date }.toSet()
        val days = sortedMapOf<LocalDate, MutableList<Entry>>()
        for (entry in entries.sortedBy { it.rank }) {     // stable, so each rank stays in calendar order
            when {
                days[entry.date] == null -> days[entry.date] = mutableListOf(entry)
                entry.key.startsWith("Dec25_") -> days.getValue(entry.date).add(entry)
                entry.rank == Rank.FirstClassFeast -> {
                    var date = entry.date.plusDays(1)
                    while (days[date] != null || date in greater) date = date.plusDays(1)
                    days[date] = mutableListOf(entry)
                }
            }
        }
        return days.flatMap { (date, list) -> list.map { MassDay(date, it.key, season(date)) } }
    }

    private fun ourLadyOnSaturday(date: LocalDate, easter: LocalDate, advent: LocalDate) = when {
        date > advent -> "SMadvent"
        date > easter.plusWeeks(7) -> "SMpentecost"
        date > easter -> "SMeaster"
        date > LocalDate.of(date.year, 2, 2) -> "SMlent"
        else -> "SMchristmas"
    }

    /** Which chants a feast has on [date]: "Quad" from Septuagesima to Easter, "Pasch" from then to the end of Pentecost week, or else "". */
    fun season(date: LocalDate): String {
        val easter = easter(date.year)
        return when {
            date < easter.minusWeeks(9) || date >= easter.plusWeeks(8) -> ""
            date < easter -> "Quad"
            else -> "Pasch"
        }
    }

    /** What is sung before Mass on [date], if it's a Sunday. The blessing of palms takes its place on Palm Sunday. */
    fun sprinkling(date: LocalDate): String? {
        val easter = easter(date.year)
        return when {
            date.dayOfWeek != DayOfWeek.SUNDAY || date == easter.minusWeeks(1) -> null
            date in easter..easter.plusWeeks(7) -> VIDI_AQUAM
            else -> ASPERGES
        }
    }

    const val ASPERGES = "Asperges me"
    const val VIDI_AQUAM = "Vidi aquam"

    /** When the feast called [key] next comes round, whether or not another Mass takes its day. Null if it isn't on a fixed day. */
    fun nextDate(key: String, today: LocalDate): LocalDate? {
        val (month, day) = Regex("([A-Z][a-z]{2})(\\d+).*").matchEntire(key)?.destructured ?: return null
        if (month !in MONTHS) return null
        val date = LocalDate.of(today.year, MONTHS.indexOf(month) + 1, day.toInt())
        return if (date < today) date.plusYears(1) else date
    }

    /** Masses from [from] on, for about a year. */
    fun from(from: LocalDate): List<MassDay> =
        (year(from.year) + year(from.year + 1)).filter { it.date >= from && it.date < from.plusYears(1) }

    /** What to open: today's Mass if it has one here, or else the next. */
    fun current(today: LocalDate): MassDay = from(today).first()

    private class Feast(val month: Int, val day: Int, val name: String)

    private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
    private fun feasts(keys: String) =
        keys.split(" ").map { Feast(MONTHS.indexOf(it.take(3)) + 1, it.drop(3).filter(Char::isDigit).toInt(), it) }

    private val FIRST_CLASS = feasts("Mar19 Mar25 May1 Jun24 Jun29 Jul1 Aug15 Sep29 Nov1")
    private val OF_THE_LORD = feasts("Jan13 Feb2 Aug6 Sep14 Nov9")
    private val SECOND_CLASS = feasts(
        "Feb22 Apr25 May11 May31 Jul2 Jul25 Jul26 Aug10 Aug16 Aug22 Aug24 Sep8 Sep15 Sep21 " +
            "Oct7 Oct11 Oct18 Oct28 Nov30 Dec21 Dec26 Dec27 Dec28"
    )
    private val VIGILS = feasts("Jun23 Jun28 Aug14")
    private val THIRD_CLASS = feasts(
        "Jan14 Jan15 Jan16 Jan17 Jan20 Jan21 Jan22 Jan23 Jan24 Jan25 Jan26 Jan27 Jan28 Jan29 Jan30 Jan31 Feb1 Feb4 " +
            "Feb5 Feb6 Feb7 Feb8 Feb9 Feb10 Feb11 Feb12 Feb23 Mar4 Mar6 Mar7 Mar8 Mar9 Mar10 Mar12 Mar17 Mar18 Mar21 " +
            "Mar24 Mar27 Mar28 Apr2 Apr4 Apr5 Apr11 Apr13 Apr14 Apr21 Apr22 Apr24 Apr26 Apr27 Apr28 Apr29 Apr30 May2 " +
            "May4 May5 May7 May9 May10 May12 May13 May15 May16 May17 May18 May19 May20 May25 May26 May27 May28 May29 " +
            "Jun1 Jun4 Jun5 Jun6 Jun10 Jun11 Jun12 Jun13 Jun14 Jun17 Jun18 Jun19 Jun21 Jun22 Jun25 Jun26 Jun30 Jul3 " +
            "Jul5 Jul7 Jul8 Jul10 Jul12 Jul14 Jul15 Jul18 Jul19 Jul20 Jul21 Jul22 Jul23 Jul28 Jul29 Jul31 Aug2 Aug4 " +
            "Aug5 Aug7 Aug8 Aug12 Aug17 Aug19 Aug20 Aug21 Aug23 Aug25 Aug27 Aug28 Aug29 Aug30 Aug31 Sep2 Sep3 Sep5 " +
            "Sep10 Sep12 Sep16 Sep18 Sep19 Sep22 Sep23 Sep27 Sep28 Sep30 Oct2 Oct3 Oct4 Oct6 Oct8 Oct9 Oct10 Oct13 " +
            "Oct14 Oct15 Oct16 Oct17 Oct19 Oct20 Oct23 Oct24 Nov4 Nov10 Nov11 Nov12 Nov13 Nov14 Nov15 Nov16 Nov17 " +
            "Nov18 Nov19 Nov20 Nov21 Nov22 Nov23 Nov24 Nov25 Nov26 Dec2 Dec3 Dec4 Dec6 Dec7 Dec11 Dec13 Dec16 Aug9"
    )
    private val COMMEMORATIONS = feasts(
        "Jan11 Jan18p Jan19 Feb3 Feb14 Feb15 Feb18 Apr17 Apr23 May3m May14 May30 Jun2 Jun9 Jun15 Jun20 Jul11 Jul16 " +
            "Jul17 Jul24c Jul27 Jul30 Aug1 Aug11 Aug13 Aug18 Aug26 Sep1 Sep9 Sep11 Sep17 Sep20 Sep24 Sep26 Oct1 Oct5 " +
            "Oct21 Oct25 Oct26 Nov8 Nov29 Dec5 Dec10 Dec29 Dec31"
    )
}
