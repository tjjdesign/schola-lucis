package com.tjjdesign.scholalucis

import java.time.LocalDate
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** What render/build-chants.js wrote: see there for the files. */
@Serializable
data class Catalog(
    /** The Masses in the Missal's order, as the list shows them. */
    val index: List<IndexSection>,
    val masses: List<ChantSet>,
    val kyriale: List<ChantSet>,
    /** Each chant's staff lines, as the size of its image in bytes and its height in pixels. */
    val chants: Map<String, List<List<Int>>>,
) {
    companion object {
        fun parse(json: ByteArray): Catalog = Json.decodeFromString(json.decodeToString())
    }
}

/** The proper of the time, of the saints, or the votive Masses, in groups by season or month. */
@Serializable
data class IndexSection(val title: String, val groups: List<IndexGroup>)

@Serializable
data class IndexGroup(val title: String, val entries: List<IndexEntry>)

/** A Mass in the list. [detail] is its day, if that's fixed. */
@Serializable
data class IndexEntry(val key: String, val detail: String, val title: String)

/** One page of chants: a Mass's propers, or a Mass of the Kyriale. [use] is when the Kyriale's is sung, and [sunday] marks a Sunday's Mass. */
@Serializable
data class ChantSet(val key: String, val title: String, val parts: List<Part>, val use: String = "", val sunday: Boolean = false) {
    /** "Kyriale IV" or "Kyriale Requiem", for a Mass of the Kyriale. */
    val kyrialeLabel: String get() = "Kyriale " + if (key == ChosenOrdinary.REQUIEM) title else key.removePrefix("mass")

    /** The name a Mass goes by, from how its Introit begins. Good Friday and the Easter Vigil have none. */
    val introit: String get() = parts.find { it.name == "Introit" }?.incipit.orEmpty()
}

/**
 * A chant, or a [reading] named by its reference. One with neither name nor incipit carries on the part before it.
 * [group] is set on the readings and the ordinary: what kind of part it is, whatever its name. A [fixed] part of the
 * ordinary stays whichever Mass of the Kyriale is picked.
 */
@Serializable
data class Part(
    val name: String,
    val incipit: String = "",
    val chant: String? = null,
    val reading: String? = null,
    val group: String? = null,
    val fixed: Boolean = false,
) {
    val title get() = name.ifBlank { incipit }
}

/** A reading's text, a few verses to a paragraph, with the same verses in both. */
@Serializable
data class Reading(val latin: List<String>, val english: List<String>)

/** Reads chants from the app's assets, keeping the last few. */
class ChantLibrary(private val readAsset: (String) -> ByteArray) {
    val catalog: Catalog by lazy { Catalog.parse(readAsset("chant/catalog.json")) }
    val readings: Map<String, Reading> by lazy {
        Json.decodeFromString<Map<String, Reading>>(readAsset("chant/readings.json").decodeToString())
    }
    private val masses by lazy { catalog.masses.associateBy { it.key } }

    private val files = object : LinkedHashMap<String, ByteArray>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ByteArray>?) = size > 8
    }

    /** The Mass called [key] with its chants for [season], or the nearest it has: most are the same all year. */
    fun mass(key: String, season: String = ""): ChantSet =
        listOf(season, "", "Quad", "Pasch").firstNotNullOfOrNull { masses[key + it] } ?: error("No Mass $key")

    /** The Mass as it's sung: with the ordinary [chosen] in the Kyriale, and the sprinkling before it on a Sunday. */
    fun asSung(mass: ChantSet, date: LocalDate?, chosen: ChosenOrdinary): ChantSet {
        val sprinkling = when {
            date != null -> LiturgicalCalendar.sprinkling(date)
            !mass.sunday || mass.key == "Quad6" -> null
            mass.key.startsWith("Pasc") -> LiturgicalCalendar.VIDI_AQUAM
            else -> LiturgicalCalendar.ASPERGES
        }
        val before = catalog.kyriale.first { it.key == "asperges" }.parts.filter { it.name == sprinkling }
        return mass.copy(parts = before.map { it.copy(group = "asperges") } + mass.parts.map { chosen.inPlaceOf(it, catalog.kyriale) })
    }

    /** The Kyriale Mass [mass] is sung with, as picked or by its day. Null on Good Friday, which has none. */
    fun kyrialeFor(mass: ChantSet, chosen: ChosenOrdinary): ChantSet? {
        val kyrie = asSung(mass, null, chosen).parts.find { it.group == "kyrie" } ?: return null
        return catalog.kyriale.find { (it.key.startsWith("mass") || it.key == ChosenOrdinary.REQUIEM) && it.parts.first().chant == kyrie.chant }
    }

    /** The name of the Credo [mass] is sung with, like "Credo I". Null if it has none. */
    fun credoFor(mass: ChantSet, chosen: ChosenOrdinary): String? =
        mass.parts.find { it.group == "credo" }?.let { chosen.inPlaceOf(it, catalog.kyriale).name }

    /** The images of one chant, with where line [index] starts and its length. */
    fun line(chant: String, index: Int): Triple<ByteArray, Int, Int> {
        val bytes = files.getOrPut(chant) { readAsset("chant/$chant.bin") }
        val lines = catalog.chants.getValue(chant)
        return Triple(bytes, lines.take(index).sumOf { it[0] }, lines[index][0])
    }
}
