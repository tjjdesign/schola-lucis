package com.thelightphone.sample

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import com.thelightphone.sdk.InitialScreen
import com.thelightphone.sdk.LightScreen
import com.thelightphone.sdk.LightViewModel
import com.thelightphone.sdk.SealedLightActivity
import com.thelightphone.sdk.ui.LightText
import com.thelightphone.sdk.ui.LightTextVariant
import com.thelightphone.sdk.ui.LightTheme
import com.thelightphone.sdk.ui.LightThemeColors
import com.thelightphone.sdk.ui.LightThemeController
import com.thelightphone.sdk.ui.LightThemeTokens
import com.thelightphone.sdk.ui.lightClickable

// The propers of the 1st Sunday of Advent, drawn at about four staff lines a screen.
// The Mass is a folder of one image per staff line, plus an index.txt listing them in order.

private const val MASS = "adv1"

private val PART_NAMES = mapOf(
    "in" to "Introit",
    "gr" to "Gradual",
    "al" to "Alleluia",
    "of" to "Offertory",
    "co" to "Communion",
)

/** One row of the page: a part's title, or one staff line. */
sealed interface ChantRow {
    val part: String

    data class Title(override val part: String) : ChantRow
    data class Staff(override val part: String, val asset: String) : ChantRow
}

class HomeScreenViewModel(
    private val readAsset: (String) -> ByteArray,
) : LightViewModel<Unit>() {

    val rows: List<ChantRow> =
        readAsset("$MASS/index.txt").decodeToString().lines()
            .filter { it.isNotBlank() }
            // File names are <order>-<part>-<line>.png
            .groupBy { it.split("-")[1] }
            .flatMap { (part, files) ->
                listOf(ChantRow.Title(part)) + files.map { ChantRow.Staff(part, "$MASS/$it") }
            }

    fun image(asset: String): ByteArray = readAsset(asset)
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

@InitialScreen
class HomeScreen(sealedActivity: SealedLightActivity) : LightScreen<Unit, HomeScreenViewModel>(sealedActivity) {

    override val viewModelClass: Class<HomeScreenViewModel>
        get() = HomeScreenViewModel::class.java

    override fun createViewModel() = HomeScreenViewModel(lightContext::readAsset)

    @Composable
    override fun Content() {
        val themeColors by LightThemeController.colors.collectAsState()
        val dark = themeColors == LightThemeColors.Dark

        LightTheme(colors = themeColors) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .background(LightThemeTokens.colors.background)
            ) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        LightText(text = "Advent I", variant = LightTextVariant.Copy)
                        LightText(
                            text = if (dark) "Light" else "Dark",
                            variant = LightTextVariant.Detail,
                            modifier = Modifier.lightClickable { LightThemeController.toggle() },
                        )
                    }
                }
                items(viewModel.rows) { row ->
                    when (row) {
                        is ChantRow.Title -> LightText(
                            text = PART_NAMES[row.part] ?: row.part,
                            variant = LightTextVariant.Detail,
                            lighten = true,
                            modifier = Modifier.padding(start = 16.dp, top = 12.dp, bottom = 4.dp),
                        )

                        is ChantRow.Staff -> StaffLine(row.asset, dark)
                    }
                }
            }
        }
    }

    @Composable
    private fun StaffLine(asset: String, dark: Boolean) {
        val bitmap = remember(asset) {
            val bytes = viewModel.image(asset)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size).asImageBitmap()
        }
        Image(
            bitmap = bitmap,
            contentDescription = null,
            contentScale = ContentScale.FillWidth,
            colorFilter = if (dark) INVERT else null,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
