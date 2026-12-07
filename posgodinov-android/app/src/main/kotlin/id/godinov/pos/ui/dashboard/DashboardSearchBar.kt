package id.godinov.pos.ui.dashboard

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import id.godinov.pos.data.local.ProductEntity
import id.godinov.pos.ui.icons.PosIcons
import id.godinov.pos.ui.theme.LocalGodinovColors
import java.text.NumberFormat
import java.util.Locale

@Composable
internal fun DashboardSearchBar(
    query: String,
    searchResults: List<ProductEntity>,
    isSearching: Boolean,
    onQueryChange: (String) -> Unit,
    onSelectProduct: (ProductEntity) -> Unit,
    onOpenCatalog: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val godinovColors = LocalGodinovColors.current
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current

    BoxWithConstraints(modifier = modifier.fillMaxWidth().zIndex(10f)) {
        val isCompactPhone = maxWidth < 600.dp
        val barHeight = if (isCompactPhone) 48.dp else 60.dp

        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(if (isCompactPhone) 8.dp else 12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                // Button Katalog on the LEFT of the search column
                Surface(
                    onClick = {
                        focusManager.clearFocus(force = true)
                        keyboardController?.hide()
                        onOpenCatalog()
                    },
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.primary,
                    contentColor = colorScheme.onPrimary,
                    shadowElevation = 2.dp,
                    modifier = Modifier.height(barHeight),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(if (isCompactPhone) 6.dp else 8.dp),
                        modifier = Modifier.padding(horizontal = if (isCompactPhone) 14.dp else 22.dp),
                    ) {
                        Icon(
                            imageVector = PosIcons.MenuBook,
                            contentDescription = null,
                            modifier = Modifier.size(if (isCompactPhone) 20.dp else 24.dp),
                        )
                        Text(
                            text = "Katalog",
                            style =
                                (if (isCompactPhone) MaterialTheme.typography.titleSmall else MaterialTheme.typography.titleMedium)
                                    .copy(fontWeight = FontWeight.Bold),
                            maxLines = 1,
                        )
                    }
                }

                // Search Bar Input
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.surfaceContainerLowest,
                    border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
                    shadowElevation = 1.dp,
                    modifier = Modifier.weight(1f).height(barHeight),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = if (isCompactPhone) 12.dp else 14.dp),
                    ) {
                        Icon(
                            imageVector = PosIcons.Search,
                            contentDescription = "Pencarian",
                            tint = colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(if (isCompactPhone) 18.dp else 20.dp),
                        )

                        Spacer(modifier = Modifier.width(if (isCompactPhone) 8.dp else 10.dp))

                        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                            if (query.isEmpty()) {
                                Text(
                                    text = if (isCompactPhone) "Cari produk / barcode..." else "Cari nama produk atau ketik barcode...",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = colorScheme.outline,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            BasicTextField(
                                value = query,
                                onValueChange = onQueryChange,
                                singleLine = true,
                                textStyle = MaterialTheme.typography.bodyMedium.copy(color = colorScheme.onSurface),
                                cursorBrush = SolidColor(colorScheme.primary),
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                                keyboardActions = KeyboardActions(
                                    onSearch = {
                                        focusManager.clearFocus(force = true)
                                        keyboardController?.hide()
                                    },
                                ),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }

                        if (isSearching) {
                            CircularProgressIndicator(
                                strokeWidth = 2.dp,
                                color = colorScheme.primary,
                                modifier = Modifier.size(18.dp),
                            )
                        } else if (query.isNotEmpty()) {
                            IconButton(
                                onClick = { onQueryChange("") },
                                modifier = Modifier.size(32.dp),
                            ) {
                                Icon(
                                    imageVector = PosIcons.Close,
                                    contentDescription = "Hapus teks pencarian",
                                    tint = colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }
                }
            }

            // Quick search results dropdown (capped at 7 most similar items)
            AnimatedVisibility(
                visible = searchResults.isNotEmpty(),
                enter = fadeIn(),
                exit = fadeOut(),
            ) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = colorScheme.surfaceContainerLowest,
                    border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
                    shadowElevation = 8.dp,
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp).shadow(6.dp, MaterialTheme.shapes.medium),
                ) {
                    LazyColumn(modifier = Modifier.fillMaxWidth()) {
                        items(searchResults, key = { it.id }) { item ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier =
                                    Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            focusManager.clearFocus(force = true)
                                            keyboardController?.hide()
                                            onSelectProduct(item)
                                        }.padding(horizontal = 16.dp, vertical = 12.dp),
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = item.name,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = colorScheme.onSurface,
                                    )
                                    if (!item.sku.isNullOrBlank()) {
                                        Text(
                                            text = "SKU: ${item.sku}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }

                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Text(
                                        text = "Rp ${formatRupiah(item.priceRupiah)}",
                                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                        color = colorScheme.primary,
                                    )
                                    Icon(
                                        imageVector = PosIcons.Add,
                                        contentDescription = "Tambahkan ke keranjang",
                                        tint = colorScheme.primary,
                                        modifier = Modifier.size(20.dp),
                                    )
                                }
                            }
                            HorizontalDivider(color = colorScheme.surfaceContainerHigh)
                        }
                    }
                }
            }
        }
    }
}

private fun formatRupiah(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(amount)
