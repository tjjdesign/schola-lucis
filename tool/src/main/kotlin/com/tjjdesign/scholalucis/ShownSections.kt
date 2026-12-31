package com.tjjdesign.scholalucis

import androidx.compose.runtime.mutableStateMapOf
import java.io.File

/**
 * Which sections are switched on, kept in [file] so a choice holds for every Mass and the next time the tool opens.
 * The propers start shown; the readings and the ordinary start hidden.
 */
class ShownSections(private val file: File) {
    private val chosen = mutableStateMapOf<String, Boolean>().apply {
        if (file.exists()) for (line in file.readLines()) put(line.drop(1), line.startsWith("+"))
    }

    operator fun get(section: Section): Boolean = chosen[section.key] ?: section.shownAtFirst

    fun toggle(section: Section) {
        chosen[section.key] = !get(section)
        file.writeText(chosen.entries.joinToString("\n") { (key, on) -> (if (on) "+" else "-") + key })
    }
}
