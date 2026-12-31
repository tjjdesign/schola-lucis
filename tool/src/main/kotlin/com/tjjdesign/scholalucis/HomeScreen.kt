package com.tjjdesign.scholalucis

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.thelightphone.sdk.InitialScreen
import com.thelightphone.sdk.LightScreen
import com.thelightphone.sdk.LightViewModel
import com.thelightphone.sdk.SealedLightActivity
import com.thelightphone.sdk.SimpleLightScreen
import com.thelightphone.sdk.ui.LightText
import com.thelightphone.sdk.ui.LightTextVariant
import com.thelightphone.sdk.ui.LightTheme
import com.thelightphone.sdk.ui.LightThemeColors
import com.thelightphone.sdk.ui.LightThemeController
import com.thelightphone.sdk.ui.LightThemeTokens
import com.thelightphone.sdk.ui.gridUnitsAsDp
import com.thelightphone.sdk.ui.lightClickable
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

private val DAY = DateTimeFormatter.ofPattern("EEEE, MMMM d", Locale.ENGLISH)

/** "Today" for the day itself, and otherwise its date. */
fun dayLabel(date: LocalDate, today: LocalDate): String = if (date == today) "Today" else DAY.format(date)

class HomeViewModel(val schola: Schola) : LightViewModel<Unit>() {

    class Page(val today: LocalDate, val day: MassDay, val mass: ChantSet) {
        /** Kept here so the page is where it was after visiting another screen. */
        val scroll = LazyListState()
        val chosen = ChosenOrdinary()
    }

    private val _page = MutableStateFlow(pageFor(LocalDate.now()))
    val page: StateFlow<Page> = _page

    private fun pageFor(today: LocalDate): Page {
        val day = LiturgicalCalendar.current(today)
        return Page(today, day, schola.library.mass(day.key, day.season))
    }

    /** Moves on to the new day's Mass when the tool is opened again on a later day. */
    override fun onScreenShow(screen: SimpleLightScreen<Unit>) {
        val today = LocalDate.now()
        if (today != _page.value.today) _page.value = pageFor(today)
    }
}

/** Opens on the propers of today's Mass, or of the next Sunday or feast. */
@InitialScreen
class HomeScreen(sealedActivity: SealedLightActivity) : LightScreen<Unit, HomeViewModel>(sealedActivity) {

    override val viewModelClass: Class<HomeViewModel>
        get() = HomeViewModel::class.java

    override fun createViewModel() = HomeViewModel(
        Schola(
            ChantLibrary(lightContext::readAsset),
            ShownSections(File(lightContext.filesDir, "sections.txt")),
        )
    )

    @Composable
    override fun Content() {
        val themeColors by LightThemeController.colors.collectAsState()
        val page by viewModel.page.collectAsState()
        val schola = viewModel.schola
        val dark = themeColors == LightThemeColors.Dark

        LightTheme(colors = themeColors) {
            key(page) {
                MassPage(schola, page.mass, page.day.date, page.chosen, dark, page.scroll) {
                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            HeaderLink("Masses") { navigateTo({ MassListScreen(it, schola, page.today) }) }
                            KyrialeLink(schola, page.mass, page.chosen) { navigateTo({ KyrialeListScreen(it, schola, page.mass, page.chosen) }) }
                            CredoLink(schola, page.mass, page.chosen) { navigateTo({ CredoListScreen(it, schola, page.mass, page.chosen) }) }
                            // shows what it changes to
                            Icon(
                                imageVector = if (dark) ThemeIcons.Sun else ThemeIcons.Moon,
                                contentDescription = if (dark) "Light theme" else "Dark theme",
                                tint = LightThemeTokens.colors.content,
                                modifier = Modifier
                                    .lightClickable(role = Role.Button) { LightThemeController.toggle() }
                                    .padding(horizontal = 16.dp, vertical = 8.dp)
                                    .size(2f.gridUnitsAsDp()),
                            )
                        }
                    }
                    item {
                        Column(modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 4.dp)) {
                            LightText(text = page.mass.title, variant = LightTextVariant.Copy)
                            LightText(text = dayLabel(page.day.date, page.today), variant = LightTextVariant.Detail, lighten = true)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun HeaderLink(text: String, onClick: () -> Unit) {
    LightText(
        text = text,
        variant = LightTextVariant.Detail,
        modifier = Modifier.lightClickable(onClick = onClick).padding(16.dp),
    )
}

/** Opens the Kyriale, and says which Mass of it is being sung. */
@Composable
fun KyrialeLink(schola: Schola, mass: ChantSet, chosen: ChosenOrdinary, onClick: () -> Unit) {
    val sung = remember(mass, chosen.mass) { schola.library.kyrialeFor(mass, chosen) } ?: return
    HeaderLink(sung.kyrialeLabel, onClick)
}

/** Opens the Credos, and says which is being sung. Only there if the Mass has one. */
@Composable
fun CredoLink(schola: Schola, mass: ChantSet, chosen: ChosenOrdinary, onClick: () -> Unit) {
    HeaderLink(schola.library.credoFor(mass, chosen) ?: return, onClick)
}
