package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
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
import id.godinov.pos.ui.icons.MonetizationOn
import id.godinov.pos.ui.icons.PosIcons

internal fun computeFastCashNominals(totalRupiah: Long): List<Long> {
    if (totalRupiah <= 0L) return listOf(10_000L, 50_000L, 100_000L, 0L)
    val higherBills = linkedSetOf<Long>()
    val step10k = ((totalRupiah / 10_000L) + 1L) * 10_000L
    val step50k = ((totalRupiah / 50_000L) + 1L) * 50_000L
    val step100k = ((totalRupiah / 100_000L) + 1L) * 100_000L
    val bills = listOf(step10k, step50k, step100k, 100_000L, 200_000L, 300_000L, 500_000L, 1_000_000L)
    for (bill in bills) {
        if (bill > totalRupiah) higherBills.add(bill)
        if (higherBills.size == 3) break
    }
    while (higherBills.size < 3) {
        higherBills.add((higherBills.lastOrNull() ?: totalRupiah) + 100_000L)
    }
    return higherBills.toList() + totalRupiah
}

@Composable
internal fun FastCashShortcutsSection(
    grandTotalRupiah: Long,
    currentCashRupiah: Long,
    isWide: Boolean,
    onSelectNominal: (Long) -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val nominals = computeFastCashNominals(grandTotalRupiah)

    Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
        Text(
            text = "UANG DITERIMA CEPAT",
            style = MaterialTheme.typography.labelMedium,
            color = colorScheme.onSurfaceVariant,
        )
        if (isWide) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                nominals.forEachIndexed { idx, nominal ->
                    val isExact = idx == nominals.lastIndex
                    FastCashChip(
                        label = if (isExact) "Uang Pas (${formatRupiahNumber(nominal)})" else "Rp ${formatRupiahNumber(nominal)}",
                        isExact = isExact,
                        selected = currentCashRupiah == nominal,
                        onClick = { onSelectNominal(nominal) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                nominals.chunked(2).forEachIndexed { rowIdx, pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        pair.forEachIndexed { colIdx, nominal ->
                            val isExact = (rowIdx * 2 + colIdx) == nominals.lastIndex
                            FastCashChip(
                                label = if (isExact) "Uang Pas (${formatRupiahNumber(nominal)})" else "Rp ${formatRupiahNumber(nominal)}",
                                isExact = isExact,
                                selected = currentCashRupiah == nominal,
                                onClick = { onSelectNominal(nominal) },
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun FastCashChip(
    label: String,
    isExact: Boolean,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 1.dp,
        border = if (selected) BorderStroke(2.dp, colorScheme.primary.copy(alpha = 0.35f)) else null,
        modifier = modifier.height(48.dp),
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 8.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = if (isExact || selected) colorScheme.primary else colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
internal fun CashTenderAndNumpadCard(
    grandTotalRupiah: Long,
    cashReceivedRupiah: Long,
    isWide: Boolean,
    onNumpadKey: (String) -> Unit,
    onBackspace: () -> Unit,
) {
    val colorScheme = MaterialTheme.colorScheme
    val diff = cashReceivedRupiah - grandTotalRupiah
    val isShort = diff < 0L

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = colorScheme.surfaceContainerLowest,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        if (isWide) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxWidth().padding(16.dp),
            ) {
                TenderDisplaysColumn(cashReceivedRupiah, diff, isShort, onBackspace, Modifier.weight(1f))
                TouchNumpadGrid(onKey = onNumpadKey, modifier = Modifier.width(268.dp))
            }
        } else {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth().padding(14.dp),
            ) {
                TenderDisplaysColumn(cashReceivedRupiah, diff, isShort, onBackspace, Modifier.fillMaxWidth())
                TouchNumpadGrid(onKey = onNumpadKey, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

@Composable
private fun TenderDisplaysColumn(
    cashReceivedRupiah: Long,
    diff: Long,
    isShort: Boolean,
    onBackspace: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = modifier) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("NOMINAL DITERIMA", style = MaterialTheme.typography.labelMedium, color = colorScheme.onSurfaceVariant)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(colorScheme.surfaceContainerLow)
                        .padding(start = 14.dp, end = 6.dp, top = 10.dp, bottom = 10.dp),
            ) {
                Text("Rp", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Medium, color = colorScheme.onSurfaceVariant)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = formatRupiahNumber(cashReceivedRupiah),
                        style = MaterialTheme.typography.headlineLarge.copy(fontSize = 32.sp),
                        fontWeight = FontWeight.Bold,
                        color = colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    IconButton(onClick = onBackspace, modifier = Modifier.size(40.dp)) {
                        Icon(
                            imageVector = PosIcons.Backspace,
                            contentDescription = "Hapus satu digit",
                            tint = colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
        }

        val containerColor = if (isShort) colorScheme.errorContainer else colorScheme.tertiaryContainer.copy(alpha = 0.15f)
        val contentColor = if (isShort) colorScheme.error else colorScheme.tertiary
        Column(
            verticalArrangement = Arrangement.spacedBy(4.dp),
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(containerColor).padding(14.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = if (isShort) "PEMBAYARAN KURANG" else "KEMBALIAN KONSUMEN",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = contentColor,
                )
                Icon(
                    imageVector = if (isShort) PosIcons.Warning else PosIcons.MonetizationOn,
                    contentDescription = null,
                    tint = contentColor,
                    modifier = Modifier.size(20.dp),
                )
            }
            Text(
                text = if (isShort) "Kurang Rp ${formatRupiahNumber(-diff)}" else "Rp ${formatRupiahNumber(diff)}",
                style = MaterialTheme.typography.headlineLarge.copy(fontSize = 30.sp),
                fontWeight = FontWeight.Bold,
                color = contentColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun TouchNumpadGrid(onKey: (String) -> Unit, modifier: Modifier = Modifier) {
    val rows = listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("C", "0", "000"))
    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = modifier) {
        rows.forEach { rowKeys ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                rowKeys.forEach { key ->
                    NumpadKeyButton(label = key, onClick = { onKey(key) }, modifier = Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun NumpadKeyButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    val isClear = label == "C"
    val isTripleZero = label == "000"
    val bgColor =
        when {
            isClear -> colorScheme.errorContainer
            isTripleZero -> colorScheme.surfaceContainer
            else -> colorScheme.surfaceContainerLow
        }
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = bgColor,
        shadowElevation = 1.dp,
        modifier = modifier.height(54.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(
                text = label,
                style = MaterialTheme.typography.headlineSmall.copy(fontSize = if (isTripleZero) 19.sp else 24.sp),
                fontWeight = FontWeight.Bold,
                color = if (isClear) colorScheme.error else colorScheme.onSurface,
            )
        }
    }
}
