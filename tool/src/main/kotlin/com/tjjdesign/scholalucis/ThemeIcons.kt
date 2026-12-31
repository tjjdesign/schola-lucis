package com.tjjdesign.scholalucis

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** A sun and a moon to match Light's icons, which have neither: the same 40-unit square and line weight. */
object ThemeIcons {
    val Sun = icon(
        "sun",
        "M20,13.5a6.5,6.5 0,1 1,0 13a6.5,6.5 0,1 1,0 -13z" +
            "M20,5v3.5M20,31.5v3.5M5,20h3.5M31.5,20h3.5" +
            "M9.4,9.4l2.5,2.5M28.1,28.1l2.5,2.5M9.4,30.6l2.5,-2.5M28.1,11.9l2.5,-2.5",
    )
    val Moon = icon("moon", "M32,23.5A13,13 0,1 1,16.5 8A10.5,10.5 0,0 0,32 23.5z")

    private fun icon(name: String, path: String) = ImageVector.Builder(name, 40.dp, 40.dp, 40f, 40f).addPath(
        pathData = addPathNodes(path),
        stroke = SolidColor(Color.White),
        strokeLineWidth = 2.5f,
        strokeLineCap = StrokeCap.Round,
        strokeLineJoin = StrokeJoin.Round,
    ).build()
}
