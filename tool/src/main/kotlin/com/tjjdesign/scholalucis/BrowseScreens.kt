package com.tjjdesign.scholalucis

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.thelightphone.sdk.SealedLightActivity
import com.thelightphone.sdk.SimpleLightScreen
import com.thelightphone.sdk.ui.LightBarButton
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

/** A list of chant pages under a back arrow. */
abstract class ListScreen(
    sealedActivity: SealedLightActivity,
    private val title: String,
    private val library: ChantLibrary,
    private val shown: ShownSections,
) : SimpleLightScreen<Unit>(sealedActivity) {

    class Entry(val title: String, val detail: String, val set: ChantSet)

    protected abstract val entries: List<Entry>
    private val scroll = LazyListState()

    @Composable
    override fun Content() {
        val themeColors by LightThemeController.colors.collectAsState()
        LightTheme(colors = themeColors) {
            Column(modifier = Modifier.fillMaxSize().background(LightThemeTokens.colors.background)) {
                LightTopBar(
                    leftButton = LightBarButton.LightIcon(LightIcons.BACK, onClick = { goBack() }),
                    center = LightTopBarCenter.Text(title),
                )
                LazyColumn(state = scroll, modifier = Modifier.fillMaxSize()) {
                    items(entries) { entry ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .lightClickable { navigateTo({ ChantScreen(it, library, shown, entry.set, entry.title) }) }
                                .padding(horizontal = 16.dp, vertical = 10.dp)
                        ) {
                            LightText(text = entry.title, variant = LightTextVariant.Copy)
                            if (entry.detail.isNotEmpty()) {
                                LightText(text = entry.detail, variant = LightTextVariant.Detail, lighten = true)
                            }
                        }
                    }
                }
            }
        }
    }
}

/** The coming year's Masses, from today on. */
class MassListScreen(
    sealedActivity: SealedLightActivity,
    library: ChantLibrary,
    shown: ShownSections,
    today: LocalDate,
) : ListScreen(sealedActivity, "Masses", library, shown) {
    override val entries = LiturgicalCalendar.from(today).map { day ->
        val mass = library.mass(day.key)
        Entry(mass.title, dayLabel(day.date, today), mass)
    }
}

class KyrialeListScreen(sealedActivity: SealedLightActivity, library: ChantLibrary, shown: ShownSections) :
    ListScreen(sealedActivity, "Kyriale", library, shown) {
    override val entries = library.catalog.kyriale.map { Entry(it.title, it.use, it) }
}

/** One Mass's propers, or one Mass of the Kyriale, under a back arrow. */
class ChantScreen(
    sealedActivity: SealedLightActivity,
    private val library: ChantLibrary,
    private val shown: ShownSections,
    set: ChantSet,
    private val title: String,
) : SimpleLightScreen<Unit>(sealedActivity) {
    private val sections = set.sections()
    private val scroll = LazyListState()

    @Composable
    override fun Content() {
        val themeColors by LightThemeController.colors.collectAsState()
        LightTheme(colors = themeColors) {
            Column(modifier = Modifier.fillMaxSize().background(LightThemeTokens.colors.background)) {
                LightTopBar(
                    leftButton = LightBarButton.LightIcon(LightIcons.BACK, onClick = { goBack() }),
                    center = LightTopBarCenter.Text(title),
                )
                ChantPage(library, sections, shown, themeColors == LightThemeColors.Dark, scroll)
            }
        }
    }
}
