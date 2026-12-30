package com.glowview.offgrid

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp

/** Original master artwork, kept at its native proportions with no tint. */
@Composable
fun OffgridBrand(dark: Boolean, modifier: Modifier = Modifier) {
    Image(
        painter = painterResource(if (dark) R.drawable.offgrid_logo_dark else R.drawable.offgrid_logo_light),
        contentDescription = "Operation OFFGRID — Digital Basecamp",
        modifier = modifier.widthIn(max = 440.dp).fillMaxWidth().aspectRatio(1694f / 414f),
        contentScale = ContentScale.Fit
    )
}
