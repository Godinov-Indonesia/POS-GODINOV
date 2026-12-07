package id.godinov.pos.ui.dashboard

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.data.local.CategoryEntity
import id.godinov.pos.data.local.ProductEntity
import id.godinov.pos.data.local.PromoPackageEntity
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
import java.util.Locale

@Composable
internal fun CatalogViewSheet(
    categories: List<CategoryEntity>,
    selectedCategoryId: String?,
    products: List<ProductEntity>,
    packages: List<PromoPackageEntity> = emptyList(),
    isLoading: Boolean,
    onSelectCategory: (String?) -> Unit,
    onSelectProduct: (ProductEntity) -> Unit,
    onSelectPackage: (PromoPackageEntity) -> Unit = {},
    onDismiss: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    BackHandler { onDismiss() }

    Surface(
        color = colorScheme.surface,
        modifier = Modifier.fillMaxSize(),
    ) {
        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
            val isCompactPhone = maxWidth < 600.dp
            val hPad = if (isCompactPhone) 14.dp else 24.dp

            Column(modifier = Modifier.fillMaxSize()) {
                // Header bar
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .background(colorScheme.surfaceContainerLowest)
                            .padding(horizontal = hPad, vertical = if (isCompactPhone) 12.dp else 16.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(
                            imageVector = PosIcons.MenuBook,
                            contentDescription = null,
                            tint = colorScheme.primary,
                            modifier = Modifier.size(if (isCompactPhone) 20.dp else 24.dp),
                        )
                        Text(
                            text = if (isCompactPhone) "Katalog Produk" else "Katalog Produk & Kategori",
                            style = (if (isCompactPhone) MaterialTheme.typography.titleMedium else MaterialTheme.typography.titleLarge).copy(fontWeight = FontWeight.Bold),
                            color = colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.size(36.dp),
                    ) {
                        Icon(
                            imageVector = PosIcons.Close,
                            contentDescription = "Tutup katalog",
                            tint = colorScheme.onSurfaceVariant,
                        )
                    }
                }

                HorizontalDivider(thickness = 1.dp, color = colorScheme.outlineVariant)

                // Category Chips Row (Horizontal Scroll)
                Row(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .background(colorScheme.surfaceContainerLowest)
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = hPad, vertical = if (isCompactPhone) 10.dp else 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                CategoryFilterChip(
                    label = "Semua Kategori",
                    isSelected = selectedCategoryId == null,
                    onClick = { onSelectCategory(null) },
                )

                for (category in categories) {
                    CategoryFilterChip(
                        label = category.name,
                        isSelected = selectedCategoryId == category.id,
                        onClick = { onSelectCategory(category.id) },
                    )
                }
            }

            HorizontalDivider(thickness = 1.dp, color = colorScheme.surfaceContainerHigh)

            // Promo Packages strip (shown when packages exist and All Categories selected)
            if (packages.isNotEmpty() && selectedCategoryId == null) {
                Row(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .background(colorScheme.surfaceContainerLow)
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 24.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    packages.forEach { pkg ->
                        Surface(
                            onClick = {
                                onSelectPackage(pkg)
                                onDismiss()
                            },
                            shape = MaterialTheme.shapes.medium,
                            color = colorScheme.secondaryContainer,
                            contentColor = colorScheme.onSecondaryContainer,
                            border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.primary.copy(alpha = 0.4f)),
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                                Text(
                                    text = "Paket: ${pkg.name}",
                                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                )
                                Text(
                                    text = "Rp ${formatRupiah(pkg.priceRupiah)}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = colorScheme.primary,
                                )
                            }
                        }
                    }
                }
                HorizontalDivider(thickness = 1.dp, color = colorScheme.surfaceContainerHigh)
            }

            // Product Cards Grid with Async Photo Fetching
            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                if (isLoading) {
                    Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                        CircularProgressIndicator(color = colorScheme.primary)
                    }
                } else if (products.isEmpty()) {
                    Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize().padding(24.dp)) {
                        Text(
                            text = "Tidak ada produk dalam kategori ini.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = colorScheme.onSurfaceVariant,
                        )
                    }
                } else {
                    LazyVerticalGrid(
                        columns = if (isCompactPhone) GridCells.Fixed(2) else GridCells.Adaptive(minSize = 180.dp),
                        contentPadding = PaddingValues(if (isCompactPhone) 12.dp else 20.dp),
                        horizontalArrangement = Arrangement.spacedBy(if (isCompactPhone) 10.dp else 14.dp),
                        verticalArrangement = Arrangement.spacedBy(if (isCompactPhone) 10.dp else 14.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(products, key = { it.id }) { product ->
                            ProductCatalogCard(
                                product = product,
                                onClick = {
                                    onSelectProduct(product)
                                    onDismiss()
                                },
                            )
                        }
                    }
                }
            }
        }
        }
    }
}

@Composable
private fun CategoryFilterChip(
    label: String,
    isSelected: Boolean,
    onClick: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = if (isSelected) colorScheme.primary else colorScheme.surfaceContainerLow,
        contentColor = if (isSelected) colorScheme.onPrimary else colorScheme.onSurface,
        border = if (isSelected) null else androidx.compose.foundation.BorderStroke(1.dp, colorScheme.outlineVariant),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge.copy(fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
        )
    }
}

@Composable
private fun ProductCatalogCard(
    product: ProductEntity,
    onClick: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme

    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.medium,
        color = colorScheme.surfaceContainerLowest,
        border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh),
        shadowElevation = 1.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Product Photo (Fetched asynchronously with caching)
            ProductAsyncImage(
                url = product.imageUrl,
                contentDescription = product.name,
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .aspectRatio(1.25f)
                        .clip(MaterialTheme.shapes.medium),
            )

            Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                Text(
                    text = product.name,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )

                if (!product.sku.isNullOrBlank()) {
                    Text(
                        text = "SKU: ${product.sku}",
                        style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp),
                        color = colorScheme.outline,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }

                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "Rp ${formatRupiah(product.priceRupiah)}",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = colorScheme.primary,
                    )

                    Surface(
                        shape = MaterialTheme.shapes.small,
                        color = colorScheme.primaryContainer,
                        contentColor = colorScheme.onPrimaryContainer,
                    ) {
                        Icon(
                            imageVector = PosIcons.Add,
                            contentDescription = "Tambahkan",
                            modifier = Modifier.padding(4.dp).size(16.dp),
                        )
                    }
                }
            }
        }
    }
}

private fun formatRupiah(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(amount)
