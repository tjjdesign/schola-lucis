package com.tjjdesign.scholalucis

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File

/**
 * The Mass of the Kyriale and the Credo to sing at every Mass, kept in [file]. Without one, each day has the one the
 * Kyriale gives it.
 */
class ChosenOrdinary(private val file: File) {
    /** A Kyriale Mass's key, like "massIV". */
    var mass: String? by mutableStateOf(null)
        private set

    /** A Credo's name, like "Credo III". */
    var credo: String? by mutableStateOf(null)
        private set

    init {
        if (file.exists()) for (line in file.readLines()) if (line.startsWith("mass")) mass = line else if (line.isNotBlank()) credo = line
    }

    /** Chooses the Mass, or goes back to each day's own if it was already chosen. */
    fun toggleMass(key: String) { mass = key.takeIf { it != mass }; save() }

    fun toggleCredo(name: String) { credo = name.takeIf { it != credo }; save() }

    private fun save() = file.writeText(listOfNotNull(mass, credo).joinToString("\n"))

    /**
     * What to sing for [part] of a Mass. A Mass without a Gloria or Credo still has none, and the day's own stays where
     * the chosen Mass has nothing to put there: Masses XVI to XVIII have no Gloria.
     */
    fun inPlaceOf(part: Part, kyriale: List<ChantSet>): Part {
        if (part.fixed) return part
        val chosen = when (part.group) {
            "credo" -> credo?.let { name -> kyriale.first { it.key == "credo" }.parts.find { it.name == name } }
            in OF_THE_MASS -> mass?.let { key -> kyriale.find { it.key == key }?.parts?.find { it.name.startsWith(part.group!!, ignoreCase = true) } }
            else -> null
        }
        return chosen?.copy(group = part.group) ?: part
    }

    companion object {
        val OF_THE_MASS = listOf("kyrie", "gloria", "sanctus", "agnus", "ite")
    }
}

/** What every screen needs. */
class Schola(val library: ChantLibrary, val shown: ShownSections, val chosen: ChosenOrdinary)
