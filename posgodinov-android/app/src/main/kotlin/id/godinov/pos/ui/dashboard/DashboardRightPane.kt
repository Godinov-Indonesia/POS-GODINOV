package id.godinov.pos.ui.dashboard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.godinov.pos.data.promo.AppliedPromoSummary
import id.godinov.pos.ui.icons.PosIcons
import java.text.NumberFormat
import java.util.Locale

@Composable
internal fun DashboardRightPane(
    itemCount: Int,
    grandTotalRupiah: Long,
    subtotalRupiah: Long,
    discountRupiah: Long,
    taxRupiah: Long,
    attachedMember: AttachedMember?,
    memberInputQuery: String,
    onMemberQueryChange: (String) -> Unit,
    onSubmitMember: (String) -> Unit,
    onRemoveMember: () -> Unit,
    onCheckout: () -> Unit,
    appliedPromoCode: String? = null,
    appliedPromos: List<AppliedPromoSummary> = emptyList(),
    onClearPromoCode: () -> Unit = {},
    registerMode: RegisterMode = RegisterMode.NORMAL,
    wasteReasonCode: String = "DAMAGED",
    onSelectWasteReason: (String) -> Unit = {},
    returnRefundMethod: String = "CASH",
    returnReasonCode: String = "DEFECTIVE",
    onSelectReturnMethod: (String) -> Unit = {},
    onSelectReturnReason: (String) -> Unit = {},
    onConfirmWasteMode: () -> Unit = {},
    onConfirmReturnMode: () -> Unit = {},
    isCompact: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val dismissIme: () -> Unit = {
        focusManager.clearFocus(force = true)
        keyboardController?.hide()
    }

    if (isCompact) {
        CompactPhoneCheckoutDock(
            itemCount = itemCount,
            grandTotalRupiah = grandTotalRupiah,
            discountRupiah = discountRupiah,
            taxRupiah = taxRupiah,
            attachedMember = attachedMember,
            memberInputQuery = memberInputQuery,
            onMemberQueryChange = onMemberQueryChange,
            onSubmitMember = onSubmitMember,
            onRemoveMember = onRemoveMember,
            onCheckout = onCheckout,
            appliedPromoCode = appliedPromoCode,
            onClearPromoCode = onClearPromoCode,
            registerMode = registerMode,
            wasteReasonCode = wasteReasonCode,
            onSelectWasteReason = onSelectWasteReason,
            returnRefundMethod = returnRefundMethod,
            returnReasonCode = returnReasonCode,
            onSelectReturnMethod = onSelectReturnMethod,
            onSelectReturnReason = onSelectReturnReason,
            onConfirmWasteMode = onConfirmWasteMode,
            onConfirmReturnMode = onConfirmReturnMode,
            dismissIme = dismissIme,
            modifier = modifier,
        )
        return
    }

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = colorScheme.surfaceContainerLowest,
        border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh),
        shadowElevation = 2.dp,
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.fillMaxSize().padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // 1. Big Grand Total Display Box
            Surface(
                shape = MaterialTheme.shapes.large,
                color =
                    when (registerMode) {
                        RegisterMode.RETURN -> colorScheme.errorContainer
                        else -> colorScheme.surfaceContainerLow
                    },
                border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.6f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 18.dp),
                ) {
                    val displayText =
                        when {
                            grandTotalRupiah < 0L -> "-Rp ${formatRupiah(-grandTotalRupiah)}"
                            else -> "Rp ${formatRupiah(grandTotalRupiah)}"
                        }
                    Text(
                        text = displayText,
                        style = MaterialTheme.typography.displayMedium.copy(
                            fontWeight = FontWeight.Black,
                            fontSize = 42.sp,
                            letterSpacing = (-1).sp,
                            lineHeight = 46.sp,
                        ),
                        color = if (registerMode == RegisterMode.RETURN) colorScheme.error else colorScheme.primary,
                    )
                }
            }

            if (registerMode == RegisterMode.WASTE) {
                Text("Alasan Pembuangan (Waste)", style = MaterialTheme.typography.labelLarge)
                ReasonChipsGrid(
                    options = listOf("DAMAGED" to "Rusak", "EXPIRED" to "Kedaluwarsa", "SPILL" to "Tumpah", "OTHER" to "Lainnya"),
                    selectedCode = wasteReasonCode,
                    onSelect = onSelectWasteReason,
                )
                Spacer(modifier = Modifier.weight(1f))
                Surface(
                    onClick = {
                        dismissIme()
                        onConfirmWasteMode()
                    },
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.secondary,
                    contentColor = colorScheme.onSecondary,
                    shadowElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth().height(72.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "SELESAIKAN WASTE (Rp 0)",
                            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black),
                        )
                    }
                }
                return@Column
            }

            if (registerMode == RegisterMode.RETURN) {
                Text("Alasan Retur", style = MaterialTheme.typography.labelLarge)
                ReasonChipsGrid(
                    options = listOf("DEFECTIVE" to "Rusak", "WRONG_ITEM" to "Salah Menu", "CUSTOMER_DISSATISFIED" to "Keluhan", "OTHER" to "Lainnya"),
                    selectedCode = returnReasonCode,
                    onSelect = onSelectReturnReason,
                )
                Text("Metode Refund", style = MaterialTheme.typography.labelLarge)
                ReasonChipsGrid(
                    options = listOf("CASH" to "Tunai", "QRIS_REVERSAL" to "QRIS", "CARD_REVERSAL" to "Kartu", "EXCHANGE" to "Tukar"),
                    selectedCode = returnRefundMethod,
                    onSelect = onSelectReturnMethod,
                )
                Spacer(modifier = Modifier.weight(1f))
                Surface(
                    onClick = {
                        dismissIme()
                        onConfirmReturnMode()
                    },
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.error,
                    contentColor = colorScheme.onError,
                    shadowElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth().height(72.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "SELESAI & CETAK STRUK RETUR",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Black),
                        )
                    }
                }
                return@Column
            }

            // 2. Member Section: Input field or Member Data Card
            Surface(
                shape = MaterialTheme.shapes.large,
                color = colorScheme.surfaceContainerLow,
                border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.6f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (attachedMember != null) {
                    // Display Member Data Card
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.weight(1f, fill = false),
                        ) {
                            Icon(
                                imageVector = PosIcons.Person,
                                contentDescription = null,
                                tint = colorScheme.primary,
                                modifier = Modifier.size(24.dp),
                            )
                            Column {
                                Text(
                                    text = attachedMember.name,
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                                    color = colorScheme.onSurface,
                                )
                                Text(
                                    text = "${attachedMember.tier} • ${attachedMember.phoneOrId}",
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colorScheme.tertiary,
                                )
                            }
                        }

                        Surface(
                            onClick = {
                                dismissIme()
                                onRemoveMember()
                            },
                            shape = MaterialTheme.shapes.small,
                            color = colorScheme.error,
                            contentColor = colorScheme.onError,
                            modifier = Modifier.height(42.dp),
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.padding(horizontal = 14.dp),
                            ) {
                                Text(
                                    text = "Hapus",
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                )
                            }
                        }
                    }
                } else {
                    // Input Member Row
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                    ) {
                        Icon(
                            imageVector = PosIcons.Person,
                            contentDescription = null,
                            tint = colorScheme.outline,
                            modifier = Modifier.size(22.dp),
                        )

                        Spacer(modifier = Modifier.width(10.dp))

                        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                            if (memberInputQuery.isEmpty()) {
                                Text(
                                    text = "Input No. HP / ID Member...",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = colorScheme.outline,
                                )
                            }
                            BasicTextField(
                                value = memberInputQuery,
                                onValueChange = onMemberQueryChange,
                                singleLine = true,
                                textStyle = MaterialTheme.typography.bodyMedium.copy(color = colorScheme.onSurface),
                                cursorBrush = SolidColor(colorScheme.primary),
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                keyboardActions = KeyboardActions(
                                    onDone = {
                                        dismissIme()
                                        onSubmitMember(memberInputQuery)
                                    },
                                ),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }

                        if (memberInputQuery.isNotEmpty()) {
                            Surface(
                                onClick = {
                                    dismissIme()
                                    onSubmitMember(memberInputQuery)
                                },
                                shape = MaterialTheme.shapes.small,
                                color = colorScheme.primary,
                                contentColor = colorScheme.onPrimary,
                                modifier = Modifier.height(42.dp),
                            ) {
                                Box(
                                    contentAlignment = Alignment.Center,
                                    modifier = Modifier.padding(horizontal = 14.dp),
                                ) {
                                    Text(
                                        text = "Cari",
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 3. Active Voucher Summary + Subtotal Card: ONLY visible when itemCount > 0
            if (itemCount > 0) {
                if (appliedPromoCode != null || appliedPromos.isNotEmpty()) {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = colorScheme.surfaceContainerLow,
                        border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.6f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            if (appliedPromoCode != null) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Icon(
                                        imageVector = PosIcons.Percent,
                                        contentDescription = null,
                                        tint = colorScheme.primary,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Text(
                                        text = "Voucher: $appliedPromoCode",
                                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                                        color = colorScheme.onSurface,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Surface(
                                        onClick = {
                                            dismissIme()
                                            onClearPromoCode()
                                        },
                                        shape = MaterialTheme.shapes.small,
                                        color = colorScheme.errorContainer,
                                        contentColor = colorScheme.onErrorContainer,
                                        modifier = Modifier.height(36.dp),
                                    ) {
                                        Box(
                                            contentAlignment = Alignment.Center,
                                            modifier = Modifier.padding(horizontal = 12.dp),
                                        ) {
                                            Text(
                                                text = "Hapus",
                                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                                            )
                                        }
                                    }
                                }
                            }

                            for (promo in appliedPromos) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text(
                                        text = "Promo: ${promo.name}",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                        color = colorScheme.tertiary,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Text(
                                        text = "-Rp ${formatRupiah(promo.discountRupiah)}",
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                        color = colorScheme.tertiary,
                                    )
                                }
                            }
                        }
                    }
                }

                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.surfaceContainerLow,
                    border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.6f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = "Subtotal Pesanan",
                                style = MaterialTheme.typography.titleSmall,
                                color = colorScheme.onSurface,
                            )
                            Text(
                                text = "Rp ${formatRupiah(subtotalRupiah)}",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = colorScheme.onSurface,
                            )
                        }

                        if (discountRupiah > 0L) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = "Promo Otomatis",
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colorScheme.error,
                                )
                                Text(
                                    text = "-Rp ${formatRupiah(discountRupiah)}",
                                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                    color = colorScheme.error,
                                )
                            }
                        }

                        if (taxRupiah > 0L) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = "Pajak (PPN)",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colorScheme.onSurfaceVariant,
                                )
                                Text(
                                    text = "Rp ${formatRupiah(taxRupiah)}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colorScheme.onSurface,
                                )
                            }
                        }
                    }
                }
            }

            // 4. Large Gap: pushes CASHOUT button to the absolute bottom!
            Spacer(modifier = Modifier.weight(1f))

            // 5. Large Full-Width CASHOUT Button (height 84dp, font 30sp, letterSpacing 2sp)
            Surface(
                onClick = {
                    dismissIme()
                    onCheckout()
                },
                shape = MaterialTheme.shapes.large,
                color = colorScheme.primary,
                contentColor = colorScheme.onPrimary,
                shadowElevation = 4.dp,
                modifier = Modifier.fillMaxWidth().height(84.dp),
            ) {
                Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "CASHOUT",
                        style = MaterialTheme.typography.displaySmall.copy(
                            fontWeight = FontWeight.Black,
                            fontSize = 30.sp,
                            letterSpacing = 2.sp,
                        ),
                    )
                }
            }
        }
    }
}

@Composable
private fun CompactPhoneCheckoutDock(
    itemCount: Int,
    grandTotalRupiah: Long,
    discountRupiah: Long,
    taxRupiah: Long,
    attachedMember: AttachedMember?,
    memberInputQuery: String,
    onMemberQueryChange: (String) -> Unit,
    onSubmitMember: (String) -> Unit,
    onRemoveMember: () -> Unit,
    onCheckout: () -> Unit,
    appliedPromoCode: String?,
    onClearPromoCode: () -> Unit,
    registerMode: RegisterMode,
    wasteReasonCode: String,
    onSelectWasteReason: (String) -> Unit,
    returnRefundMethod: String,
    returnReasonCode: String,
    onSelectReturnMethod: (String) -> Unit,
    onSelectReturnReason: (String) -> Unit,
    onConfirmWasteMode: () -> Unit,
    onConfirmReturnMode: () -> Unit,
    dismissIme: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colorScheme = MaterialTheme.colorScheme

    Surface(
        shape = MaterialTheme.shapes.extraLarge,
        color = colorScheme.surfaceContainerLowest,
        border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh),
        shadowElevation = 3.dp,
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (registerMode == RegisterMode.WASTE) {
                ReasonChipsGrid(
                    options = listOf("DAMAGED" to "Rusak", "EXPIRED" to "Kedaluwarsa", "SPILL" to "Tumpah", "OTHER" to "Lainnya"),
                    selectedCode = wasteReasonCode,
                    onSelect = onSelectWasteReason,
                )
                Surface(
                    onClick = {
                        dismissIme()
                        onConfirmWasteMode()
                    },
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.secondary,
                    contentColor = colorScheme.onSecondary,
                    shadowElevation = 2.dp,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "SELESAIKAN WASTE (Rp 0)",
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Black),
                            maxLines = 1,
                        )
                    }
                }
                return@Column
            }

            if (registerMode == RegisterMode.RETURN) {
                ReasonChipsGrid(
                    options = listOf("DEFECTIVE" to "Rusak", "WRONG_ITEM" to "Salah Menu", "CUSTOMER_DISSATISFIED" to "Keluhan", "OTHER" to "Lainnya"),
                    selectedCode = returnReasonCode,
                    onSelect = onSelectReturnReason,
                )
                ReasonChipsGrid(
                    options = listOf("CASH" to "Tunai", "QRIS_REVERSAL" to "QRIS", "CARD_REVERSAL" to "Kartu", "EXCHANGE" to "Tukar"),
                    selectedCode = returnRefundMethod,
                    onSelect = onSelectReturnMethod,
                )
                Surface(
                    onClick = {
                        dismissIme()
                        onConfirmReturnMode()
                    },
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.error,
                    contentColor = colorScheme.onError,
                    shadowElevation = 2.dp,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "SELESAI & CETAK STRUK RETUR",
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Black),
                            maxLines = 1,
                        )
                    }
                }
                return@Column
            }

            // Slim Member Row
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = colorScheme.surfaceContainerLow,
                border = androidx.compose.foundation.BorderStroke(1.dp, colorScheme.surfaceContainerHigh.copy(alpha = 0.6f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (attachedMember != null) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                    ) {
                        Icon(
                            imageVector = PosIcons.Person,
                            contentDescription = null,
                            tint = colorScheme.primary,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = "${attachedMember.name} • ${attachedMember.tier}",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                            color = colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                        Surface(
                            onClick = {
                                dismissIme()
                                onRemoveMember()
                            },
                            shape = MaterialTheme.shapes.small,
                            color = colorScheme.errorContainer,
                            contentColor = colorScheme.onErrorContainer,
                        ) {
                            Text(
                                text = "Hapus",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                } else {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp),
                    ) {
                        Icon(
                            imageVector = PosIcons.Person,
                            contentDescription = null,
                            tint = colorScheme.outline,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                            if (memberInputQuery.isEmpty()) {
                                Text(
                                    text = "Input No. HP / ID Member...",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colorScheme.outline,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            BasicTextField(
                                value = memberInputQuery,
                                onValueChange = onMemberQueryChange,
                                singleLine = true,
                                textStyle = MaterialTheme.typography.bodySmall.copy(color = colorScheme.onSurface),
                                cursorBrush = SolidColor(colorScheme.primary),
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                keyboardActions = KeyboardActions(
                                    onDone = {
                                        dismissIme()
                                        onSubmitMember(memberInputQuery)
                                    },
                                ),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                        if (memberInputQuery.isNotEmpty()) {
                            Surface(
                                onClick = {
                                    dismissIme()
                                    onSubmitMember(memberInputQuery)
                                },
                                shape = MaterialTheme.shapes.small,
                                color = colorScheme.primary,
                                contentColor = colorScheme.onPrimary,
                            ) {
                                Text(
                                    text = "Cari",
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                )
                            }
                        }
                    }
                }
            }

            if (itemCount > 0 && appliedPromoCode != null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp),
                ) {
                    Icon(
                        imageVector = PosIcons.Percent,
                        contentDescription = null,
                        tint = colorScheme.primary,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        text = "Voucher: $appliedPromoCode",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Surface(
                        onClick = {
                            dismissIme()
                            onClearPromoCode()
                        },
                        shape = MaterialTheme.shapes.small,
                        color = colorScheme.errorContainer,
                        contentColor = colorScheme.onErrorContainer,
                    ) {
                        Text(
                            text = "Hapus",
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        )
                    }
                }
            }

            // Compact Total + CASHOUT Row
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    val metaParts = buildList {
                        add("$itemCount item")
                        if (discountRupiah > 0L) add("Diskon -Rp ${formatRupiah(discountRupiah)}")
                        if (taxRupiah > 0L) add("Pajak Rp ${formatRupiah(taxRupiah)}")
                    }
                    Text(
                        text = metaParts.joinToString(" • "),
                        style = MaterialTheme.typography.labelSmall,
                        color = colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    val displayText =
                        if (grandTotalRupiah < 0L) "-Rp ${formatRupiah(-grandTotalRupiah)}"
                        else "Rp ${formatRupiah(grandTotalRupiah)}"
                    Text(
                        text = displayText,
                        style = MaterialTheme.typography.headlineSmall.copy(
                            fontWeight = FontWeight.Black,
                            fontSize = 22.sp,
                            letterSpacing = (-0.5).sp,
                        ),
                        color = colorScheme.primary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                Surface(
                    onClick = {
                        dismissIme()
                        onCheckout()
                    },
                    shape = MaterialTheme.shapes.large,
                    color = colorScheme.primary,
                    contentColor = colorScheme.onPrimary,
                    shadowElevation = 3.dp,
                    modifier = Modifier.height(50.dp),
                ) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier.padding(horizontal = 22.dp),
                    ) {
                        Text(
                            text = "CASHOUT",
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Black,
                                letterSpacing = 1.sp,
                            ),
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

private fun formatRupiah(amount: Long): String =
    NumberFormat.getIntegerInstance(Locale.GERMANY).format(amount)
