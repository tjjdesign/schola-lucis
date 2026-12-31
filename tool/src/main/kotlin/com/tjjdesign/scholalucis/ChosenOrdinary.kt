package com.tjjdesign.scholalucis

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** What's picked in the Kyriale for one Mass. Until something is, it has what the Kyriale gives its day. */
class ChosenOrdinary {
    /** The key of a Kyriale Mass, like "massIV", or "requiem". */
    var mass: String? by mutableStateOf(null)

    /** A Credo's name, like "Credo III". */
    var credo: String? by mutableStateOf(null)

    /**
     * What to sing for [part] of the Mass. One without a Gloria or Credo still has none, and the day's own stays where
     * the picked Mass has nothing to put there: Masses XVI to XVIII have no Gloria.
     */
    fun inPlaceOf(part: Part, kyriale: List<ChantSet>): Part {
        if (part.fixed) return part
        fun find(key: String?, name: String) = kyriale.find { it.key == key }?.parts?.find { it.name.startsWith(name, ignoreCase = true) }
        val picked = when (part.group) {
            "credo" -> kyriale.first { it.key == "credo" }.parts.find { it.name == credo }
            "ite" -> find(mass, if (mass == REQUIEM) "Requiescant" else "Ite")
            in OF_THE_MASS -> find(mass, part.group!!)
            else -> null
        }
        return picked?.copy(name = picked.name.substringBefore(" ("), group = part.group) ?: part
    }

    companion object {
        const val REQUIEM = "requiem"
        val OF_THE_MASS = listOf("kyrie", "gloria", "sanctus", "agnus", "ite")
    }
}

/** What every screen needs. */
class Schola(val library: ChantLibrary, val shown: ShownSections)
