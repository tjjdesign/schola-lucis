package com.tjjdesign.scholalucis

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.thelightphone.sdk.ui.LightIcon
import com.thelightphone.sdk.ui.LightIcons
import com.thelightphone.sdk.ui.LightText
import com.thelightphone.sdk.ui.LightTextVariant
import com.thelightphone.sdk.ui.LightThemeTokens
import com.thelightphone.sdk.ui.lightClickable

private const val STAFF_WIDTH = 1080f

/** One row of a section: a staff line, a reading's reference, or a few verses of a reading. */
sealed interface ChantRow {
    data class Staff(val chant: String, val line: Int, val height: Int) : ChantRow
    data class Reference(val text: String) : ChantRow
    data class Verses(val latin: String, val english: String) : ChantRow
}

/** What one switch shows or hides: a titled part, and any that carry it on. */
class Section(val title: String, val key: String, val shownAtFirst: Boolean, val parts: List<Part>)

fun ChantSet.sections(): List<Section> {
    val sections = mutableListOf<Section>()
    for (part in parts) {
        val last = sections.lastOrNull()
        if (last != null && (part.title.isBlank() || part.title == last.title && part.reading == null)) {
            sections[sections.lastIndex] = Section(last.title, last.key, last.shownAtFirst, last.parts + part)
        } else {
            sections += Section(part.title, part.group ?: part.title, shownAtFirst = part.group == null, listOf(part))
        }
    }
    return sections
}

fun ChantLibrary.rows(section: Section): List<ChantRow> = section.parts.flatMap { part ->
    if (part.reading != null) {
        val reading = readings.getValue(part.reading)
        listOf(ChantRow.Reference(part.reading)) + reading.latin.zip(reading.english, ChantRow::Verses)
    } else {
        catalog.chants.getValue(part.chant!!).mapIndexed { i, (_, height) -> ChantRow.Staff(part.chant, i, height) }
    }
}

/** The [sections], one under another, below [header], each with a switch that shows or hides it. */
@Composable
fun ChantPage(
    library: ChantLibrary,
    sections: List<Section>,
    shown: ShownSections,
    dark: Boolean,
    state: LazyListState,
    modifier: Modifier = Modifier,
    header: LazyListScope.() -> Unit = {},
) {
    LazyColumn(state = state, modifier = modifier.fillMaxSize().background(LightThemeTokens.colors.background)) {
        header()
        sections.forEachIndexed { index, section ->
            val open = shown[section]
            // the keys keep the page where it is as sections above open and close
            item(key = "title $index") { SectionTitle(section, open) { shown.toggle(section) } }
            if (open) {
                val rows = library.rows(section)
                items(rows.size, key = { "$index $it" }) { ChantRowView(library, rows[it], dark) }
            }
        }
    }
}

@Composable
private fun SectionTitle(section: Section, open: Boolean, onToggle: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().lightClickable(role = Role.Switch, onClick = onToggle).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        LightText(
            text = section.title,
            variant = LightTextVariant.Detail,
            lighten = !open,
            modifier = Modifier.weight(1f).padding(end = 16.dp),
        )
        Switch(open, if (open) "shown" else "hidden")
    }
}

/** Light's own switch. */
@Composable
fun Switch(on: Boolean, description: String, modifier: Modifier = Modifier) = LightIcon(
    icon = if (on) LightIcons.TOGGLE_STATE_ON else LightIcons.TOGGLE_STATE_OFF,
    contentDescription = description,
    modifier = modifier,
)

@Composable
private fun ChantRowView(library: ChantLibrary, row: ChantRow, dark: Boolean) {
    when (row) {
        is ChantRow.Staff -> StaffLine(library, row, dark)
        is ChantRow.Reference -> LightText(
            text = row.text,
            variant = LightTextVariant.Detail,
            lighten = true,
            modifier = Modifier.padding(horizontal = 16.dp),
        )

        is ChantRow.Verses -> Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
            LightText(text = row.latin, variant = LightTextVariant.Copy)
            LightText(
                text = row.english,
                variant = LightTextVariant.Detail,
                lighten = true,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
    }
}

/** Turns the black-on-white images into white-on-black for the dark theme. */
private val INVERT = ColorFilter.colorMatrix(
    ColorMatrix(
        floatArrayOf(
            -1f, 0f, 0f, 0f, 255f,
            0f, -1f, 0f, 0f, 255f,
            0f, 0f, -1f, 0f, 255f,
            0f, 0f, 0f, 1f, 0f,
        )
    )
)

@Composable
private fun StaffLine(library: ChantLibrary, row: ChantRow.Staff, dark: Boolean) {
    val bitmap = remember(row) {
        val (bytes, start, length) = library.line(row.chant, row.line)
        BitmapFactory.decodeByteArray(bytes, start, length).asImageBitmap()
    }
    Image(
        bitmap = bitmap,
        contentDescription = null,
        contentScale = ContentScale.FillWidth,
        colorFilter = if (dark) INVERT else null,
        modifier = Modifier.fillMaxWidth().aspectRatio(STAFF_WIDTH / row.height),
    )
}
