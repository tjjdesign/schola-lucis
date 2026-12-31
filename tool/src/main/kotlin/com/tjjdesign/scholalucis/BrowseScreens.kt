package com.tjjdesign.scholalucis

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.thelightphone.sdk.SealedLightActivity
import com.thelightphone.sdk.SimpleLightScreen
import com.thelightphone.sdk.ui.LightBarButton
import com.thelightphone.sdk.ui.LightIcon
import com.thelightphone.sdk.ui.LightIcons
import com.thelightphone.sdk.ui.LightText
import com.thelightphone.sdk.ui.LightTextVariant
import com.thelightphone.sdk.ui.LightTheme
import com.thelightphone.sdk.ui.LightThemeColors
import com.thelightphone.sdk.ui.LightThemeController
import com.thelightphone.sdk.ui.LightThemeTokens
import com.thelightphone.sdk.ui.LightTopBar
import com.thelightphone.sdk.ui.LightTopBarCenter
import com.thelightphone.sdk.ui.lightClickable
import java.time.LocalDate

/** A list under a back arrow. */
abstract class ListScreen(sealedActivity: SealedLightActivity, start: Int = 0) : SimpleLightScreen<Unit>(sealedActivity) {
    private val scroll = LazyListState(firstVisibleItemIndex = start)

    protected abstract val title: String

    protected abstract fun LazyListScope.rows()

    @Composable
    override fun Content() {
        val themeColors by LightThemeController.colors.collectAsState()
        LightTheme(colors = themeColors) {
            Column(modifier = Modifier.fillMaxSize().background(LightThemeTokens.colors.background)) {
                LightTopBar(
                    leftButton = LightBarButton.LightIcon(LightIcons.BACK, onClick = { goBack() }),
                    center = LightTopBarCenter.Text(title),
                )
                LazyColumn(state = scroll, modifier = Modifier.fillMaxSize()) { rows() }
            }
        }
    }
}

@Composable
private fun Entry(title: String, detail: String, modifier: Modifier = Modifier, indent: Dp = 0.dp, introit: String = "", underline: Boolean = false) {
    Column(modifier = modifier.padding(start = 16.dp + indent, end = 16.dp, top = 10.dp, bottom = 10.dp)) {
        LightText(text = title, variant = LightTextVariant.Copy, underline = underline)
        if (detail.isNotEmpty() || introit.isNotEmpty()) {
            // LightText has no italics, so this is its Detail style by hand
            Text(
                text = buildAnnotatedString {
                    append(detail)
                    if (detail.isNotEmpty() && introit.isNotEmpty()) append(" \u2022 ")
                    withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { append(introit) }
                },
                style = LightThemeTokens.typography.detail,
                color = LightThemeTokens.colors.contentSecondary,
            )
        }
    }
}

/** What's coming up, and then every Mass in the Missal, in sections that open and close. */
class MassListScreen(
    sealedActivity: SealedLightActivity,
    private val schola: Schola,
    private val today: LocalDate,
) : ListScreen(sealedActivity) {
    override val title = "Masses"
    private val library = schola.library
    private val year = LiturgicalCalendar.from(today)
    private val next = year.asReversed().associateBy { it.key }     // so the first of each is the one kept
    private val open = mutableStateMapOf<String, Boolean>()

    override fun LazyListScope.rows() {
        section("Coming up", 0) {
            val soon = year.takeWhile { it.date < today.plusDays(30) }
            items(soon.size, key = { "soon $it" }) { i ->
                val day = soon[i]
                val mass = library.mass(day.key, day.season)
                MassEntry(mass.title, dayLabel(day.date, today), 1, mass, day.date)
            }
        }
        for (part in library.catalog.index) section(part.title, 0) {
            val votive = part == library.catalog.index.last()
            for (group in part.groups) section(group.title, 1, part.title) {
                items(group.entries, key = { "${group.title} ${it.key}" }) { entry ->
                    // a votive Mass is for now; the others are for when they next come round
                    val day = next[entry.key].takeUnless { votive }
                    val date = day?.date ?: LiturgicalCalendar.nextDate(entry.key, today).takeUnless { votive }
                    val mass = library.mass(entry.key, LiturgicalCalendar.season(date ?: today))
                    MassEntry(entry.title, entry.detail.ifEmpty { day?.let { dayLabel(it.date, today) }.orEmpty() }, 2, mass, day?.date)
                }
            }
        }
    }

    private fun LazyListScope.section(title: String, level: Int, within: String = "", content: LazyListScope.() -> Unit) {
        val key = "$within/$title"
        val isOpen = open[key] == true
        item(key = key) {
            Row(
                modifier = Modifier.fillMaxWidth().lightClickable(role = Role.Button) { open[key] = !isOpen }.padding(end = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Entry(title, "", Modifier.weight(1f), INDENT * level)
                LightIcon(icon = if (isOpen) LightIcons.UP else LightIcons.DOWN, contentDescription = if (isOpen) "Close" else "Open")
            }
        }
        if (isOpen) content()
    }

    @Composable
    private fun MassEntry(title: String, detail: String, level: Int, mass: ChantSet, date: LocalDate?) = Entry(
        title, detail,
        Modifier.fillMaxWidth().lightClickable { navigateTo({ MassScreen(it, schola, mass, title, date) }) },
        INDENT * level,
        mass.introit,
    )

    private companion object {
        val INDENT = 16.dp
    }
}

/** One of a list to pick from, with its [title] underlined if it's the [current] one. */
@Composable
private fun Option(title: String, detail: String, current: Boolean, onClick: () -> Unit) = Entry(
    title, detail,
    Modifier.fillMaxWidth().semantics { selected = current }.lightClickable(role = Role.RadioButton, onClick = onClick),
    underline = current,
)

/** The Masses of the Kyriale, underlining the one [mass] is sung with. Pressing another switches to it. */
class KyrialeListScreen(
    sealedActivity: SealedLightActivity,
    private val schola: Schola,
    private val mass: ChantSet,
    private val chosen: ChosenOrdinary,
) : ListScreen(sealedActivity, start = schola.options().indexOf(schola.library.kyrialeFor(mass, chosen)).coerceAtLeast(0)) {

    override val title get() = schola.library.kyrialeFor(mass, chosen)?.kyrialeLabel ?: "Kyriale"

    override fun LazyListScope.rows() = items(schola.options(), key = { it.key }) { set ->
        Option(set.title, set.use, set == schola.library.kyrialeFor(mass, chosen)) {
            chosen.mass = set.key
            schola.shown.show(ChosenOrdinary.OF_THE_MASS)
        }
    }

    private companion object {
        fun Schola.options() = library.catalog.kyriale.filter { it.key.startsWith("mass") || it.key == ChosenOrdinary.REQUIEM }
    }
}

/** The six Credos, picked in the same way. */
class CredoListScreen(
    sealedActivity: SealedLightActivity,
    private val schola: Schola,
    private val mass: ChantSet,
    private val chosen: ChosenOrdinary,
) : ListScreen(sealedActivity) {

    override val title get() = schola.library.credoFor(mass, chosen) ?: "Credo"

    override fun LazyListScope.rows() = items(schola.library.catalog.kyriale.first { it.key == "credo" }.parts, key = { it.name }) { credo ->
        Option(credo.name, "", credo.name == schola.library.credoFor(mass, chosen)) {
            chosen.credo = credo.name
            schola.shown.show(listOf("credo"))
        }
    }
}

/** One Mass from the list, under a back arrow. */
class MassScreen(
    sealedActivity: SealedLightActivity,
    private val schola: Schola,
    private val mass: ChantSet,
    private val title: String,
    private val date: LocalDate?,
) : SimpleLightScreen<Unit>(sealedActivity) {
    private val scroll = LazyListState()
    private val chosen = ChosenOrdinary()

    @Composable
    override fun Content() {
        val themeColors by LightThemeController.colors.collectAsState()
        LightTheme(colors = themeColors) {
            Column(modifier = Modifier.fillMaxSize().background(LightThemeTokens.colors.background)) {
                LightTopBar(
                    leftButton = LightBarButton.LightIcon(LightIcons.BACK, onClick = { goBack() }),
                    center = LightTopBarCenter.Text(title),
                )
                MassPage(schola, mass, date, chosen, themeColors == LightThemeColors.Dark, scroll) {
                    item {
                        Row {
                            KyrialeLink(schola, mass, chosen) { navigateTo({ KyrialeListScreen(it, schola, mass, chosen) }) }
                            CredoLink(schola, mass, chosen) { navigateTo({ CredoListScreen(it, schola, mass, chosen) }) }
                        }
                    }
                }
            }
        }
    }
}

/** [mass] with the ordinary [chosen] in the Kyriale, on [date] if it's known. */
@Composable
fun MassPage(
    schola: Schola,
    mass: ChantSet,
    date: LocalDate?,
    chosen: ChosenOrdinary,
    dark: Boolean,
    scroll: LazyListState,
    header: LazyListScope.() -> Unit = {},
) {
    val sections = remember(mass, date, chosen.mass, chosen.credo) {
        schola.library.asSung(mass, date, chosen).sections()
    }
    ChantPage(schola.library, sections, schola.shown, dark, scroll, header = header)
}
