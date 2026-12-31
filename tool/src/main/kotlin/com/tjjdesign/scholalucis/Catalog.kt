package com.tjjdesign.scholalucis

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** What render/build-chants.js wrote: see there for the files. */
@Serializable
data class Catalog(
    val masses: List<ChantSet>,
    val kyriale: List<ChantSet>,
    /** Each chant's staff lines, as the size of its PNG in bytes and its height in pixels. */
    val chants: Map<String, List<List<Int>>>,
) {
    companion object {
        fun parse(json: ByteArray): Catalog = Json.decodeFromString(json.decodeToString())
    }
}

/** One page of chants: a Mass's propers, or a Mass of the Kyriale. [use] is when the Kyriale's is sung. */
@Serializable
data class ChantSet(val key: String, val title: String, val parts: List<Part>, val use: String = "")

/**
 * A chant, or a [reading] named by its reference. One with neither name nor incipit carries on the part before it.
 * [group] is set on the readings and the ordinary: what kind of part it is, whatever its name.
 */
@Serializable
data class Part(
    val name: String,
    val incipit: String = "",
    val chant: String? = null,
    val reading: String? = null,
    val group: String? = null,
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

    fun mass(key: String): ChantSet = masses.getValue(key)

    /** The PNGs of one chant, with where line [index] starts and its length. */
    fun line(chant: String, index: Int): Triple<ByteArray, Int, Int> {
        val bytes = files.getOrPut(chant) { readAsset("chant/$chant.bin") }
        val lines = catalog.chants.getValue(chant)
        return Triple(bytes, lines.take(index).sumOf { it[0] }, lines[index][0])
    }
}
