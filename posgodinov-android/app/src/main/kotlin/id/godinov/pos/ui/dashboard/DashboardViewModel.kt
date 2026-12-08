package id.godinov.pos.ui.dashboard

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import id.godinov.pos.BuildConfig
import id.godinov.pos.R
import id.godinov.pos.data.crypto.verifyStaffPin
import id.godinov.pos.data.local.ActiveCartState
import id.godinov.pos.data.local.ActiveCartStore
import id.godinov.pos.data.local.ActiveShiftSession
import id.godinov.pos.data.local.BoundTerminal
import id.godinov.pos.data.local.CartDraftDao
import id.godinov.pos.data.local.CartDraftWithItems
import id.godinov.pos.data.local.CartLineItem
import id.godinov.pos.data.local.CatalogDao
import id.godinov.pos.data.local.FlushOutcome
import id.godinov.pos.data.local.LocalTransactionDao
import id.godinov.pos.data.local.LocalTransactionEntity
import id.godinov.pos.data.local.LocalTransactionItemEntity
import id.godinov.pos.data.local.OutboxDao
import id.godinov.pos.data.local.OutboxEntityType
import id.godinov.pos.data.local.OutboxSyncWorker
import id.godinov.pos.data.local.PosDatabase
import id.godinov.pos.data.local.PosSecurityEventType
import id.godinov.pos.data.local.PrinterRole
import id.godinov.pos.data.local.ProductEntity
import id.godinov.pos.data.local.PromoEntity
import id.godinov.pos.data.local.PromoPackageEntity
import id.godinov.pos.data.local.PromoPackageItemEntity
import id.godinov.pos.data.local.PromoProductEntity
import id.godinov.pos.data.local.ReceiptConfigState
import id.godinov.pos.data.local.SavedPrinterConfig
import id.godinov.pos.data.local.SavedPrinterProfile
import id.godinov.pos.data.local.SecurityEventLogger
import id.godinov.pos.data.local.TerminalStorage
import id.godinov.pos.data.local.buildFtsPrefixQuery
import id.godinov.pos.data.network.LookupTransactionDetail
import id.godinov.pos.data.network.MasterDataSyncResult
import id.godinov.pos.data.network.MenuOrderAckResult
import id.godinov.pos.data.network.MenuOrderDto
import id.godinov.pos.data.network.MenuOrdersFetchResult
import id.godinov.pos.data.network.PosMenuOrdersApi
import id.godinov.pos.data.network.PosQrisApiResult
import id.godinov.pos.data.network.PosQrisIntentDto
import id.godinov.pos.data.network.PosQrisPaymentApi
import id.godinov.pos.data.network.PosShiftApi
import id.godinov.pos.data.network.PosTransactionsApi
import id.godinov.pos.data.network.ReceiptLogoCache
import id.godinov.pos.data.network.ReturnableFetchResult
import id.godinov.pos.data.network.ShiftReconcileSummaryResult
import id.godinov.pos.data.network.TransactionLookupResult
import id.godinov.pos.data.network.fetchMasterData
import id.godinov.pos.data.network.isCurrentlyOnline
import id.godinov.pos.data.network.observeIsOnline
import id.godinov.pos.data.printer.BluetoothThermalPrinter
import id.godinov.pos.data.printer.EscPosReceiptBuilder
import id.godinov.pos.data.printer.PrinterResult
import id.godinov.pos.data.printer.QrBitmapEncoder
import id.godinov.pos.data.printer.ReceiptLineData
import id.godinov.pos.data.printer.ReceiptPrintData
import id.godinov.pos.data.printer.ThermalPrinterManager
import id.godinov.pos.data.promo.PromoEvalCartLine
import id.godinov.pos.data.promo.PromoEvaluationResult
import id.godinov.pos.data.promo.PromoEvaluator
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

internal sealed interface DashboardEvent {
    data class ShowMessage(val message: String, val isError: Boolean = false) : DashboardEvent
    data object ShiftClosed : DashboardEvent
    data object KioskExitGranted : DashboardEvent
}

internal class DashboardViewModel : ViewModel() {
    private val _uiState = MutableStateFlow(DashboardUiState())
    val uiState: StateFlow<DashboardUiState> = _uiState.asStateFlow()

    private val _events = MutableSharedFlow<DashboardEvent>(extraBufferCapacity = 8)
    val events: SharedFlow<DashboardEvent> = _events.asSharedFlow()

    private var appContext: Context? = null
    private var catalogDao: CatalogDao? = null
    private var cartDraftDao: CartDraftDao? = null
    private var outboxDao: OutboxDao? = null
    private var localTransactionDao: LocalTransactionDao? = null
    private var cartStore: ActiveCartStore? = null

    private var searchDebounceJob: Job? = null
    private var dynamicQrisCreateJob: Job? = null
    private var dynamicQrisPollJob: Job? = null
    private var dynamicQrisTimerJob: Job? = null
    private var initializedShiftId: String? = null
    private var observersStarted = false
    private var isLockingQrOrder = false
    private var isSubmittingWaste = false
    private var isSubmittingReturn = false
    private val inFlightMenuOrderIds = mutableSetOf<String>()
    private var cachedDeviceId: String = ""
    private var cachedPromos: List<PromoEntity> = emptyList()
    private var cachedPromoProducts: List<PromoProductEntity> = emptyList()
    private var cachedPackages: List<PromoPackageEntity> = emptyList()
    private var cachedPackageItems: List<PromoPackageItemEntity> = emptyList()
    private var cachedProductsById: Map<String, ProductEntity> = emptyMap()

    fun initialize(
        context: Context,
        terminal: BoundTerminal,
        activeShift: ActiveShiftSession,
    ) {
        if (initializedShiftId == activeShift.shiftId) return
        initializedShiftId = activeShift.shiftId
        val safeCtx = context.applicationContext
        appContext = safeCtx

        val db = PosDatabase.getInstance(safeCtx)
        catalogDao = db.catalogDao()
        cartDraftDao = db.cartDraftDao()
        outboxDao = db.outboxDao()
        localTransactionDao = db.localTransactionDao()

        val store = cartStore ?: ActiveCartStore(db.cartDraftDao()).also { cartStore = it }

        dynamicQrisCreateJob?.cancel()
        dynamicQrisCreateJob = null
        stopDynamicQrisLoops()
        _uiState.update {
            it.copy(
                terminal = terminal,
                activeShift = activeShift,
                isShiftOverThreeDays = computeIsShiftOverThreeDays(activeShift),
                isThreeDayWarningDismissed = false,
                isCloseShiftPreCheckOpen = false,
                closeShiftPreCheck = null,
                isCloseShiftPageOpen = false,
                closeShiftModel = CloseShiftUiModel(),
                isPaymentSheetOpen = false,
                isProcessingPayment = false,
                dynamicQris = DynamicQrisUiState(),
                pendingTransactionId = null,
                pendingShortCode = "",
                selectedHistoryItems = emptyList(),
                discountPercent = 0,
                discountNominalRupiah = 0L,
            )
        }

        viewModelScope.launch {
            store.restoreActiveDraft(activeShift.staffId)
            val storage = TerminalStorage(safeCtx)
            cachedDeviceId = withContext(Dispatchers.IO) { storage.getOrCreateDeviceId() }
            val printerConfig = withContext(Dispatchers.IO) { storage.getPrinterConfig() }
            val printerProfiles = withContext(Dispatchers.IO) { storage.getPrinterProfiles() }
            val outletAddress = withContext(Dispatchers.IO) { storage.getOutletAddress() }
            val receiptConfig = withContext(Dispatchers.IO) { storage.getReceiptConfig() }
            val paymentConfig = withContext(Dispatchers.IO) { storage.getPaymentConfig() }
            val cachedLogoPath = withContext(Dispatchers.IO) { ReceiptLogoCache.getCachedLogoFile(safeCtx)?.absolutePath }
            val meta = withContext(Dispatchers.IO) { db.catalogDao().getSyncMeta() }
            reloadPromoCacheFromRoom(db.catalogDao())
            val bName = meta?.businessName?.ifBlank { null } ?: withContext(Dispatchers.IO) { storage.getBusinessName() }
            val oName = meta?.outletName?.ifBlank { null } ?: withContext(Dispatchers.IO) { storage.getOutletName() }
            _uiState.update {
                it.copy(
                    businessName = bName,
                    outletName = oName,
                    outletAddress = outletAddress,
                    receiptConfig = receiptConfig,
                    paymentConfig = paymentConfig,
                    receiptLogoPath = cachedLogoPath,
                    receiptLogoVersion = if (cachedLogoPath != null) System.currentTimeMillis() else 0L,
                    deviceId = cachedDeviceId,
                    printerConfig = printerConfig,
                    printerProfiles = printerProfiles,
                    promoPackages = cachedPackages,
                    masterDataVersion = meta?.version ?: 1L,
                    blindCloseEnabled = meta?.blindCloseEnabled ?: true,
                    voidThresholdQty = meta?.voidThresholdQty ?: 5,
                    maxQtyDecreaseBeforeVoid = meta?.maxQtyDecreaseBeforeVoid ?: 3,
                    heldOrderMaxCount = meta?.heldOrderMaxCount ?: 3,
                    heldOrderTtlMinutes = meta?.heldOrderTtlMinutes ?: 5,
                    allowReviewQueueFallback = meta?.allowReviewQueueFallback ?: true,
                    requireSupervisorForVoid = meta?.requireSupervisorForVoid ?: false,
                    requireSupervisorForReturn = meta?.requireSupervisorForReturn ?: false,
                    kioskExitPermission = meta?.kioskExitPermission ?: "KIOSK_EXIT",
                    kioskExitPinHash = meta?.kioskExitPinHash.orEmpty(),
                    historyScope = meta?.historyScope ?: "ACTIVE_SHIFT",
                    promoEvaluation = evaluatePromosFor(it.cart, it.appliedPromoCode),
                )
            }
            launch { syncReceiptLogo(safeCtx, receiptConfig, storage) }

            if (bName.isBlank() && isCurrentlyOnline(safeCtx)) {
                val syncRes = fetchMasterData(BuildConfig.API_BASE_URL, terminal.deviceToken)
                if (syncRes is MasterDataSyncResult.Success) {
                    storage.saveMasterData(syncRes.snapshot)
                    val refreshedMeta = withContext(Dispatchers.IO) { db.catalogDao().getSyncMeta() }
                    val resolvedBName = refreshedMeta?.businessName?.ifBlank { null } ?: withContext(Dispatchers.IO) { storage.getBusinessName() }
                    val resolvedOName = refreshedMeta?.outletName?.ifBlank { null } ?: withContext(Dispatchers.IO) { storage.getOutletName() }
                    val resolvedAddress = withContext(Dispatchers.IO) { storage.getOutletAddress() }
                    val resolvedReceiptConfig = withContext(Dispatchers.IO) { storage.getReceiptConfig() }
                    val resolvedPaymentConfig = withContext(Dispatchers.IO) { storage.getPaymentConfig() }
                    _uiState.update {
                        it.copy(
                            businessName = resolvedBName.ifBlank { it.businessName },
                            outletName = resolvedOName.ifBlank { it.outletName },
                            outletAddress = resolvedAddress,
                            receiptConfig = resolvedReceiptConfig,
                            paymentConfig = resolvedPaymentConfig,
                        )
                    }
                    syncReceiptLogo(safeCtx, resolvedReceiptConfig, storage)
                }
            }
        }

        if (!observersStarted) {
            observersStarted = true
            viewModelScope.launch {
                launch {
                    store.state.collectLatest { cart ->
                        val nextCode = if (cart.items.isEmpty()) null else _uiState.value.appliedPromoCode
                        val eval = evaluatePromosFor(cart, nextCode)
                        _uiState.update {
                            it.copy(
                                cart = cart,
                                appliedPromoCode = nextCode,
                                enteredPromoCode = if (cart.items.isEmpty()) "" else it.enteredPromoCode,
                                promoEvaluation = eval,
                                pendingTransactionId = if (cart.items.isEmpty()) null else it.pendingTransactionId,
                                pendingShortCode = if (cart.items.isEmpty()) "" else it.pendingShortCode,
                            )
                        }
                    }
                }
                launch {
                    store.observeHeldOrders().collectLatest { held ->
                        _uiState.update { it.copy(heldOrders = held, heldOrdersCount = held.size) }
                    }
                }
                launch {
                    val observerCtx = appContext ?: safeCtx
                    observeIsOnline(observerCtx).collectLatest { online ->
                        _uiState.update { it.copy(isOnline = online) }
                        if (online) {
                            viewModelScope.launch { OutboxSyncWorker.flushPendingNow(observerCtx) }
                        }
                    }
                }
                launch {
                    db.outboxDao().observeUnsyncedCount().collectLatest { unsynced ->
                        _uiState.update { it.copy(unsyncedOutboxCount = unsynced) }
                    }
                }
                launch {
                    db.catalogDao().observeCategories().collectLatest { catList ->
                        _uiState.update { it.copy(catalogCategories = catList) }
                    }
                }
                launch {
                    val preloaded = withContext(Dispatchers.IO) {
                        db.catalogDao().getProductsPage(categoryId = null, limit = 80, offset = 0)
                    }
                    _uiState.update { it.copy(catalogProducts = preloaded, isCatalogLoading = false) }
                }
                launch {
                    _uiState
                        .map { it.activeShift?.shiftId }
                        .distinctUntilChanged()
                        .collectLatest { sid ->
                            if (!sid.isNullOrBlank()) {
                                db.localTransactionDao().observeByShift(sid).collectLatest { txs ->
                                    if (_uiState.value.historyScope == "ACTIVE_SHIFT") {
                                        _uiState.update { it.copy(historyTransactions = txs) }
                                    }
                                }
                            } else {
                                _uiState.update { it.copy(historyTransactions = emptyList()) }
                            }
                        }
                }
                launch {
                    while (true) {
                        val cur = _uiState.value
                        val over3d = computeIsShiftOverThreeDays(cur.activeShift)
                        if (over3d != cur.isShiftOverThreeDays) {
                            _uiState.update { it.copy(isShiftOverThreeDays = over3d) }
                        }
                        if (cur.isOnline && cur.activeShift != null) {
                            fetchMenuQrOrdersQuietly()
                        }
                        delay(15_000L)
                    }
                }
            }
        }
    }

    fun onDismissThreeDayShiftWarning() = _uiState.update { it.copy(isThreeDayWarningDismissed = true) }

    private suspend fun syncReceiptLogo(
        context: Context,
        config: ReceiptConfigState,
        storage: TerminalStorage,
    ) {
        val logoFile = ReceiptLogoCache.syncLogoIfNeeded(context, config, storage, BuildConfig.API_BASE_URL)
        _uiState.update {
            it.copy(
                receiptLogoPath = logoFile?.absolutePath,
                receiptLogoVersion = if (logoFile != null) System.currentTimeMillis() else 0L,
            )
        }
    }

    private fun computeIsShiftOverThreeDays(shift: ActiveShiftSession?): Boolean {
        val openedAt = shift?.openedAtEpochMs ?: return false
        return openedAt > 0L && (System.currentTimeMillis() - openedAt) >= THREE_DAYS_MS
    }

    /**
     * Updates search query and triggers debounced search.
     * Reloads 7 most similar items exactly 1.7 seconds after user stops typing.
     */
    fun onSearchQueryChange(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
        searchDebounceJob?.cancel()

        val trimmed = query.trim()
        if (trimmed.isEmpty()) {
            _uiState.update { it.copy(searchResults = emptyList(), isSearching = false) }
            return
        }

        searchDebounceJob =
            viewModelScope.launch {
                delay(SEARCH_DEBOUNCE_MS)
                performSearch(trimmed)
            }
    }

    private suspend fun performSearch(query: String) {
        val dao = catalogDao ?: return
        _uiState.update { it.copy(isSearching = true) }
        val ftsQuery = buildFtsPrefixQuery(query)

        val results =
            withContext(Dispatchers.IO) {
                // 1. Exact barcode check
                val exactBarcode = dao.findByBarcode(query)
                if (exactBarcode != null) {
                    return@withContext listOf(exactBarcode)
                }

                // 2. FTS4 full text prefix search (capped at 7 items)
                if (ftsQuery.isNotEmpty()) {
                    val ftsResults = dao.searchProductsFts(ftsQuery, categoryId = null, limit = 7, offset = 0)
                    if (ftsResults.isNotEmpty()) return@withContext ftsResults
                }

                // 3. Fallback catalog slice search
                dao.getProductsPage(categoryId = null, limit = 7, offset = 0)
                    .filter { it.name.contains(query, ignoreCase = true) || it.sku?.contains(query, ignoreCase = true) == true }
            }

        _uiState.update {
            it.copy(
                searchResults = results.take(7),
                isSearching = false,
            )
        }
    }

    fun onSelectSearchResult(product: ProductEntity) {
        when (_uiState.value.registerMode) {
            RegisterMode.WASTE -> addProductToWasteCart(product)
            RegisterMode.RETURN -> {
                emitMessage("Mode Retur aktif. Selesaikan atau batalkan Mode Retur dahulu.", isError = true)
            }
            RegisterMode.NORMAL -> {
                cartStore?.addProduct(product)
                _uiState.update { it.copy(searchQuery = "", searchResults = emptyList()) }
                emitMessage("Ditambahkan: ${product.name}")
            }
        }
    }

    fun onOpenCatalog() {
        _uiState.update { it.copy(isCatalogOpen = true) }
        if (_uiState.value.catalogProducts.isEmpty()) {
            loadCatalogProducts(categoryId = null)
        }
    }

    fun onSelectCatalogCategory(categoryId: String?) {
        _uiState.update { it.copy(selectedCategoryId = categoryId) }
        loadCatalogProducts(categoryId)
    }

    private fun loadCatalogProducts(categoryId: String?) {
        val dao = catalogDao ?: return
        viewModelScope.launch {
            val products = withContext(Dispatchers.IO) {
                dao.getProductsPage(categoryId = categoryId, limit = 80, offset = 0)
            }
            _uiState.update { it.copy(catalogProducts = products, isCatalogLoading = false) }
        }
    }

    fun onSelectCatalogProduct(product: ProductEntity) {
        when (_uiState.value.registerMode) {
            RegisterMode.WASTE -> addProductToWasteCart(product)
            RegisterMode.RETURN -> {
                _uiState.update { it.copy(isCatalogOpen = false) }
                emitMessage("Mode Retur aktif. Selesaikan atau batalkan Mode Retur dahulu.", isError = true)
            }
            RegisterMode.NORMAL -> {
                cartStore?.addProduct(product)
                _uiState.update { it.copy(isCatalogOpen = false) }
            }
        }
    }

    private fun addProductToWasteCart(product: ProductEntity) {
        _uiState.update { current ->
            val idx = current.wasteCartItems.indexOfFirst { it.productId == product.id }
            val updated =
                if (idx >= 0) {
                    current.wasteCartItems.toMutableList().apply {
                        val existing = this[idx]
                        this[idx] = existing.copy(quantity = existing.quantity + 1)
                    }
                } else {
                    current.wasteCartItems + WasteCartLine(product.id, product.name, 1)
                }
            current.copy(
                wasteCartItems = updated,
                isCatalogOpen = false,
                searchQuery = "",
                searchResults = emptyList(),
            )
        }
        emitMessage("Ditambahkan ke Mode Waste (Rp 0): ${product.name}")
    }

    fun onSelectCatalogPackage(pkg: PromoPackageEntity) {
        cartStore?.addPackage(pkg)
        _uiState.update { it.copy(isCatalogOpen = false) }
        emitMessage("Paket ditambahkan: ${pkg.name}")
    }

    fun onPromoCodeChange(code: String) = _uiState.update { it.copy(enteredPromoCode = code) }

    fun onApplyPromoCode(rawCode: String) {
        val code = rawCode.trim()
        if (code.isEmpty()) return
        val current = _uiState.value
        val eval = evaluatePromosFor(current.cart, code)
        if (eval.codeError != null) {
            _uiState.update { it.copy(promoEvaluation = eval) }
            emitMessage(eval.codeError, isError = true)
        } else {
            _uiState.update {
                it.copy(
                    appliedPromoCode = eval.appliedCode ?: code,
                    enteredPromoCode = eval.appliedCode ?: code,
                    promoEvaluation = eval,
                )
            }
            emitMessage("Voucher ${eval.appliedCode ?: code} diterapkan.")
        }
    }

    fun onClearPromoCode() {
        val current = _uiState.value
        val eval = evaluatePromosFor(current.cart, null)
        _uiState.update {
            it.copy(
                enteredPromoCode = "",
                appliedPromoCode = null,
                promoEvaluation = eval,
            )
        }
        emitMessage("Voucher promo dilepas.")
    }

    private suspend fun reloadPromoCacheFromRoom(dao: CatalogDao) {
        withContext(Dispatchers.IO) {
            cachedPromos = dao.getAllPromos()
            cachedPromoProducts = dao.getAllPromoProducts()
            cachedPackages = dao.getAllPackages()
            cachedPackageItems = dao.getAllPackageItems()
            cachedProductsById = dao.getProductsPage(null, 500, 0).associateBy { it.id }
        }
    }

    private fun evaluatePromosFor(
        cart: ActiveCartState,
        enteredCode: String?,
    ): PromoEvaluationResult {
        val lines =
            cart.items.map { item ->
                val prod = if (item.packageId == null) cachedProductsById[item.productId] else null
                PromoEvalCartLine(
                    lineId = item.productId,
                    productId = if (item.packageId == null) item.productId else null,
                    categoryId = prod?.categoryId,
                    unitPriceRupiah = item.unitPriceRupiah,
                    quantity = item.quantity,
                    packageId = item.packageId,
                )
            }
        return PromoEvaluator.evaluate(
            cartLines = lines,
            promos = cachedPromos,
            promoProducts = cachedPromoProducts,
            productsById = cachedProductsById,
            enteredCode = enteredCode,
        )
    }

    fun onCloseCatalog() {
        _uiState.update { it.copy(isCatalogOpen = false) }
    }

    fun onIncreaseQuantity(productId: String) {
        val currentQty = _uiState.value.cart.items.firstOrNull { it.productId == productId }?.quantity ?: 0
        cartStore?.setItemQuantity(productId, currentQty + 1)
    }

    fun onDecreaseQuantity(productId: String) {
        val current = _uiState.value
        val item = current.cart.items.firstOrNull { it.productId == productId } ?: return
        if (current.cart.isLockedRecall) {
            emitMessage(
                "Pending otomatis terkunci: tidak bisa kurangi qty. Gunakan Void Pending jika batal.",
                isError = true,
            )
            return
        }
        val newQty = item.quantity - 1
        val overCap = current.cart.qtyDecreaseCount >= current.maxQtyDecreaseBeforeVoid
        if (newQty <= 0 || overCap) {
            _uiState.update {
                it.copy(
                    pendingVoidTarget =
                        PendingVoidTarget.CartLine(
                            item = item,
                            qtyAfter = newQty.coerceAtLeast(0),
                            escalatedFromQtyDrop = overCap || item.quantity >= current.voidThresholdQty,
                            requiresSupervisor = current.requireSupervisorForVoid || overCap || item.quantity >= current.voidThresholdQty,
                        ),
                )
            }
            return
        }
        cartStore?.setItemQuantity(productId, newQty, incrementDecreaseCounter = true)
    }

    fun onRemoveItem(productId: String) {
        val current = _uiState.value
        val item = current.cart.items.firstOrNull { it.productId == productId } ?: return
        if (current.cart.isLockedRecall) {
            emitMessage(
                "Pending otomatis terkunci: tidak bisa hapus baris. Gunakan Void Pending jika batal.",
                isError = true,
            )
            return
        }
        val overCap = current.cart.qtyDecreaseCount >= current.maxQtyDecreaseBeforeVoid
        val escalated = overCap || item.quantity >= current.voidThresholdQty
        val requiresSup = current.requireSupervisorForVoid || escalated
        _uiState.update {
            it.copy(
                pendingVoidTarget =
                    PendingVoidTarget.CartLine(
                        item = item,
                        qtyAfter = 0,
                        escalatedFromQtyDrop = escalated,
                        requiresSupervisor = requiresSup,
                    ),
            )
        }
    }

    fun onUpdateItemNote(productId: String, note: String) = cartStore?.updateItemNote(productId, note) ?: Unit

    fun onMemberQueryChange(query: String) = _uiState.update { it.copy(memberInputQuery = query) }

    fun onSubmitMember(query: String) {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return
        val displayName = if (trimmed.matches(Regex("\\d+"))) "Kak Pelanggan ($trimmed)" else "Kak $trimmed"
        val member = AttachedMember("mem-${trimmed.hashCode()}", displayName, "Member Gold", trimmed)
        _uiState.update { it.copy(attachedMember = member, memberInputQuery = "") }
        emitMessage("Member terverifikasi: ${member.name} (${member.tier})")
    }

    fun onRemoveMember() {
        _uiState.update { it.copy(attachedMember = null, memberInputQuery = "") }
        emitMessage("Data member dilepas.")
    }

    fun onOpenHoldSheet() {
        val current = _uiState.value
        if (current.registerMode != RegisterMode.NORMAL) {
            emitMessage("Pending hanya berlaku pada keranjang penjualan normal.", isError = true)
            return
        }
        if (current.cart.items.isEmpty()) {
            emitMessage("Keranjang kosong, tidak ada pesanan untuk ditahan.", isError = true)
            return
        }
        if (current.cart.isLockedRecall) {
            emitMessage("Pesanan pending yang ditarik otomatis tidak boleh di-pending lagi.", isError = true)
            return
        }
        if (current.heldOrders.size >= current.heldOrderMaxCount) {
            emitMessage("Maksimal ${current.heldOrderMaxCount} pesanan pending tercapai. Selesaikan pending dulu.", isError = true)
            return
        }
        val ttlMs = current.heldOrderTtlMinutes * 60_000L
        val nowMs = System.currentTimeMillis()
        if (current.heldOrders.any { nowMs - it.draft.createdAtEpochMs >= ttlMs }) {
            emitMessage("Ada pending lewat ${current.heldOrderTtlMinutes} menit yang harus diselesaikan dulu.", isError = true)
            return
        }
        _uiState.update { it.copy(isHeldListSheetOpen = false, isHoldSheetOpen = true) }
    }

    fun onConfirmHoldOrder(label: String) {
        viewModelScope.launch {
            val success = cartStore?.holdCurrentOrder(label) == true
            if (success) {
                _uiState.update {
                    it.copy(
                        isHoldSheetOpen = false,
                        pendingTransactionId = null,
                        pendingShortCode = "",
                    )
                }
                emitMessage("Pesanan \"$label\" berhasil ditahan.")
            }
        }
    }

    fun onDismissHoldSheet() = _uiState.update { it.copy(isHoldSheetOpen = false) }

    fun onOpenHeldListSheet() = _uiState.update { it.copy(isHeldListSheetOpen = true) }

    fun onResumeHeldOrder(draftId: String) {
        viewModelScope.launch {
            val success = cartStore?.resumeHeldOrder(draftId) == true
            if (success) {
                _uiState.update { it.copy(isHeldListSheetOpen = false) }
                emitMessage("Pesanan aktif dipulihkan.")
            }
        }
    }

    fun onDismissHeldListSheet() = _uiState.update { it.copy(isHeldListSheetOpen = false) }

    fun onOpenVoidSheet() {
        val current = _uiState.value
        if (current.cart.items.isEmpty()) {
            emitMessage("Keranjang sudah kosong.", isError = true)
            return
        }
        val totalQty = current.cart.items.sumOf { it.quantity }
        val requiresSup = current.requireSupervisorForVoid || totalQty >= current.voidThresholdQty
        _uiState.update {
            it.copy(
                pendingVoidTarget = PendingVoidTarget.ActiveCart(current.cart.draftId, requiresSup),
            )
        }
    }

    fun onRequestVoidHeldOrder(draft: CartDraftWithItems) {
        val current = _uiState.value
        val totalQty = draft.items.sumOf { it.quantity }
        val requiresSup = current.requireSupervisorForVoid || totalQty >= current.voidThresholdQty
        _uiState.update {
            it.copy(
                isHeldListSheetOpen = false,
                pendingVoidTarget = PendingVoidTarget.HeldOrder(draft, requiresSup),
            )
        }
    }

    fun onDismissVoidSheet() = _uiState.update { it.copy(pendingVoidTarget = null) }

    fun onSubmitVoidReason(
        reasonCode: String,
        reasonNotes: String,
    ) {
        val current = _uiState.value
        val target = current.pendingVoidTarget ?: return
        _uiState.update { it.copy(pendingVoidTarget = null) }
        if (target.requiresSupervisor) {
            requestSupervisorApproval(
                PendingSupervisorAuth.VoidApproval(
                    target = target,
                    reasonCode = reasonCode,
                    reasonNotes = reasonNotes,
                ),
            )
        } else {
            executeVoid(target = target, reasonCode = reasonCode, reasonNotes = reasonNotes, authorizedBy = null)
        }
    }

    private fun executeVoid(
        target: PendingVoidTarget,
        reasonCode: String,
        reasonNotes: String,
        authorizedBy: String?,
        reviewStatus: String = if (authorizedBy != null) "APPROVED_LOCAL" else "NONE",
    ) {
        val current = _uiState.value
        val context = appContext ?: return
        val shift = current.activeShift ?: return
        viewModelScope.launch {
            val deviceId = resolveDeviceId(context)
            val nowMs = System.currentTimeMillis()
            val shiftId = shift.shiftId.ifBlank { UUID.randomUUID().toString() }
            val voidLogId = UUID.randomUUID().toString()

            when (target) {
                is PendingVoidTarget.ActiveCart -> {
                    val snapItems = current.cart.items
                    val totalQty = snapItems.sumOf { it.quantity }
                    val payload =
                        buildVoidLogPayloadJson(
                            voidLogId = voidLogId,
                            shiftId = shiftId,
                            deviceId = deviceId,
                            staffId = shift.staffId,
                            authorizedBy = authorizedBy,
                            scope = "HELD_ORDER",
                            heldCartId = target.draftId,
                            qtyBefore = totalQty,
                            qtyAfter = 0,
                            valueAmountRupiah = snapItems.sumOf { it.lineTotalRupiah },
                            reasonCode = reasonCode,
                            reasonNotes = reasonNotes,
                            itemsSnapshot = snapItems,
                            reviewStatus = reviewStatus,
                            nowMs = nowMs,
                        )
                    OutboxSyncWorker.enqueueAndSchedule(
                        context,
                        OutboxEntityType.VOID_LOG,
                        voidLogId,
                        payload,
                        current.masterDataVersion,
                    )
                    cartStore?.clearActiveCart()
                    _uiState.update {
                        it.copy(
                            discountPercent = 0,
                            discountNominalRupiah = 0L,
                            pendingTransactionId = null,
                            pendingShortCode = "",
                        )
                    }
                    emitMessage("Keranjang dibatalkan & dicatat ke log Void.")
                }

                is PendingVoidTarget.HeldOrder -> {
                    val snapItems =
                        target.draft.items.map {
                            CartLineItem(
                                productId = it.productId,
                                productName = it.productName,
                                sku = it.sku,
                                unitPriceRupiah = it.unitPriceRupiah,
                                quantity = it.quantity,
                                note = it.note,
                            )
                        }
                    val totalQty = snapItems.sumOf { it.quantity }
                    val payload =
                        buildVoidLogPayloadJson(
                            voidLogId = voidLogId,
                            shiftId = shiftId,
                            deviceId = deviceId,
                            staffId = shift.staffId,
                            authorizedBy = authorizedBy,
                            scope = "HELD_ORDER",
                            heldCartId = target.draft.draft.draftId,
                            qtyBefore = totalQty,
                            qtyAfter = 0,
                            valueAmountRupiah = snapItems.sumOf { it.lineTotalRupiah },
                            reasonCode = reasonCode,
                            reasonNotes = reasonNotes,
                            itemsSnapshot = snapItems,
                            reviewStatus = reviewStatus,
                            nowMs = nowMs,
                        )
                    OutboxSyncWorker.enqueueAndSchedule(
                        context,
                        OutboxEntityType.VOID_LOG,
                        voidLogId,
                        payload,
                        current.masterDataVersion,
                    )
                    withContext(Dispatchers.IO) { cartDraftDao?.deleteDraft(target.draft.draft.draftId) }
                    emitMessage("Pesanan tertahan \"${target.draft.draft.holdLabel}\" dibatalkan.")
                }

                is PendingVoidTarget.CartLine -> {
                    val deltaQty = (target.item.quantity - target.qtyAfter).coerceAtLeast(1)
                    val valueAmount = target.item.unitPriceRupiah * deltaQty
                    val payload =
                        buildVoidLogPayloadJson(
                            voidLogId = voidLogId,
                            shiftId = shiftId,
                            deviceId = deviceId,
                            staffId = shift.staffId,
                            authorizedBy = authorizedBy,
                            scope = "CART_LINE",
                            productId = target.item.productId,
                            qtyBefore = target.item.quantity,
                            qtyAfter = target.qtyAfter,
                            valueAmountRupiah = valueAmount,
                            reasonCode = reasonCode,
                            reasonNotes = reasonNotes,
                            reviewStatus = reviewStatus,
                            nowMs = nowMs,
                        )
                    OutboxSyncWorker.enqueueAndSchedule(
                        context,
                        OutboxEntityType.VOID_LOG,
                        voidLogId,
                        payload,
                        current.masterDataVersion,
                    )
                    if (target.escalatedFromQtyDrop) {
                        SecurityEventLogger.log(
                            context = context,
                            eventType = PosSecurityEventType.QTY_DECREASE_ESCALATED,
                            severity = "WARN",
                            shiftId = shiftId,
                            staffId = shift.staffId,
                            details =
                                mapOf(
                                    "product_id" to target.item.productId,
                                    "qty_before" to target.item.quantity,
                                    "qty_after" to target.qtyAfter,
                                ),
                            masterDataVersion = current.masterDataVersion,
                        )
                    }
                    cartStore?.setItemQuantity(target.item.productId, target.qtyAfter)
                    emitMessage("Item \"${target.item.productName}\" dibatalkan & dicatat ke log Void.")
                }
            }
        }
    }

    fun onOpenWasteSheet() {
        val current = _uiState.value
        if (current.registerMode == RegisterMode.NORMAL && current.cart.items.isNotEmpty()) {
            emitMessage("Kosongkan atau Tahan keranjang penjualan sebelum masuk Mode Waste.", isError = true)
            return
        }
        _uiState.update {
            it.copy(
                registerMode = RegisterMode.WASTE,
                wasteCartItems = emptyList(),
                wasteReasonCode = "DAMAGED",
                wasteNotes = "",
                isCatalogOpen = true,
            )
        }
    }

    fun onExitSpecialMode() {
        _uiState.update {
            it.copy(
                registerMode = RegisterMode.NORMAL,
                wasteCartItems = emptyList(),
                returnItems = emptyList(),
                returnTargetTxId = "",
                returnShortCode = "",
                returnAuthorizedBy = null,
                returnReviewStatus = "NONE",
            )
        }
    }

    fun onIncreaseWasteQty(productId: String) {
        _uiState.update { cur ->
            cur.copy(
                wasteCartItems =
                    cur.wasteCartItems.map { w ->
                        if (w.productId == productId) w.copy(quantity = w.quantity + 1) else w
                    },
            )
        }
    }

    fun onDecreaseWasteQty(productId: String) {
        _uiState.update { cur ->
            val updated =
                cur.wasteCartItems.mapNotNull { w ->
                    if (w.productId != productId) w
                    else if (w.quantity <= 1) null else w.copy(quantity = w.quantity - 1)
                }
            cur.copy(wasteCartItems = updated)
        }
    }

    fun onSelectWasteReason(code: String) = _uiState.update { it.copy(wasteReasonCode = code) }

    fun onConfirmWasteModeTransaction() {
        if (isSubmittingWaste) return
        val current = _uiState.value
        val items = current.wasteCartItems
        val context = appContext ?: return
        val shift = current.activeShift ?: return
        if (items.isEmpty()) {
            emitMessage("Pilih minimal 1 produk untuk diselesaikan sebagai Waste.", isError = true)
            return
        }
        isSubmittingWaste = true
        val reasonCode = current.wasteReasonCode
        val reasonText = current.wasteNotes.ifBlank { reasonCode }
        viewModelScope.launch {
            try {
                val deviceId = resolveDeviceId(context)
                val nowMs = System.currentTimeMillis()
                val shiftId = shift.shiftId.ifBlank { UUID.randomUUID().toString() }
                for (item in items) {
                    val wasteId = UUID.randomUUID().toString()
                    val payload =
                        buildWastePayloadV2Json(
                            wasteId = wasteId,
                            shiftId = shiftId,
                            deviceId = deviceId,
                            staffId = shift.staffId,
                            productId = item.productId,
                            quantity = item.quantity,
                            reasonCode = reasonCode,
                            reason = reasonText,
                            nowMs = nowMs,
                        )
                    OutboxSyncWorker.enqueueAndSchedule(
                        context,
                        OutboxEntityType.WASTE,
                        wasteId,
                        payload,
                        current.masterDataVersion,
                    )
                }

                _uiState.update {
                    it.copy(
                        registerMode = RegisterMode.NORMAL,
                        wasteCartItems = emptyList(),
                        wasteNotes = "",
                    )
                }

                val wasteTargets =
                    current.printerProfiles.filter { it.role != PrinterRole.KITCHEN }.ifEmpty { current.printerProfiles }
                ThermalPrinterManager.printToAllEnabled(context, wasteTargets) { profile ->
                    EscPosReceiptBuilder.buildWasteSlipBytes(
                        outletName = current.outletName,
                        cashierName = shift.staffName,
                        reasonCode = reasonCode,
                        items = items.map { it.productName to it.quantity },
                        paperWidthMm = profile.paperWidthMm,
                    )
                }

                emitMessage("Transaksi Waste (Total Rp 0, ${items.sumOf { it.quantity }} item) selesai dicatat.")
            } finally {
                isSubmittingWaste = false
            }
        }
    }

    fun onDismissWasteSheet() = _uiState.update { it.copy(isWasteSheetOpen = false) }

    fun onConfirmWaste(
        productId: String,
        productName: String,
        quantity: Int,
        reasonCode: String,
        notes: String,
    ) {
        if (isSubmittingWaste) return
        val current = _uiState.value
        val context = appContext ?: return
        val shift = current.activeShift ?: return
        isSubmittingWaste = true
        _uiState.update { it.copy(isWasteSheetOpen = false) }
        viewModelScope.launch {
            try {
                val deviceId = resolveDeviceId(context)
                val wasteId = UUID.randomUUID().toString()
                val payload =
                    buildWastePayloadV2Json(
                        wasteId = wasteId,
                        shiftId = shift.shiftId.ifBlank { UUID.randomUUID().toString() },
                        deviceId = deviceId,
                        staffId = shift.staffId,
                        productId = productId,
                        quantity = quantity,
                        reasonCode = reasonCode,
                        reason = notes,
                        nowMs = System.currentTimeMillis(),
                    )
                OutboxSyncWorker.enqueueAndSchedule(
                    context,
                    OutboxEntityType.WASTE,
                    wasteId,
                    payload,
                    current.masterDataVersion,
                )
                emitMessage("Waste $quantity x $productName dicatat ke antrean sinkronisasi.")
            } finally {
                isSubmittingWaste = false
            }
        }
    }

    fun onOpenHistorySheet() {
        val firstLocal = _uiState.value.historyTransactions.firstOrNull()
        _uiState.update {
            it.copy(
                isHistorySheetOpen = true,
                lookupResult = null,
                lookupError = null,
                selectedHistoryItems = emptyList(),
            )
        }
        viewModelScope.launch {
            refreshLocalHistoryIfAllScope()
            val target = _uiState.value.historyTransactions.firstOrNull() ?: firstLocal
            if (target != null) {
                val items = withContext(Dispatchers.IO) { localTransactionDao?.getItemsForTransaction(target.id).orEmpty() }
                _uiState.update { it.copy(selectedHistoryItems = items) }
            }
        }
    }

    fun onDismissHistorySheet() =
        _uiState.update { it.copy(isHistorySheetOpen = false, selectedHistoryItems = emptyList()) }

    fun onSelectHistoryTransaction(tx: LocalTransactionEntity) {
        viewModelScope.launch {
            val items = withContext(Dispatchers.IO) { localTransactionDao?.getItemsForTransaction(tx.id).orEmpty() }
            _uiState.update { it.copy(selectedHistoryItems = items) }
        }
    }

    private suspend fun refreshLocalHistoryIfAllScope() {
        val dao = localTransactionDao ?: return
        val shiftId = _uiState.value.activeShift?.shiftId.orEmpty()
        if (_uiState.value.historyScope == "ACTIVE_SHIFT" && shiftId.isNotBlank()) return
        val recent = withContext(Dispatchers.IO) { dao.getRecent(50) }
        _uiState.update { it.copy(historyTransactions = recent) }
    }

    fun onLookupTransactionByCode(code: String) {
        val terminal = _uiState.value.terminal ?: return
        if (_uiState.value.isLookingUpTx) return
        _uiState.update { it.copy(isLookingUpTx = true, lookupError = null) }
        viewModelScope.launch {
            when (val res = PosTransactionsApi.lookupTransactionByCode(BuildConfig.API_BASE_URL, terminal.deviceToken, code)) {
                is TransactionLookupResult.Success -> {
                    _uiState.update { it.copy(isLookingUpTx = false, lookupResult = res.transaction) }
                }
                is TransactionLookupResult.Failure -> {
                    _uiState.update { it.copy(isLookingUpTx = false, lookupResult = null, lookupError = res.message) }
                }
            }
        }
    }

    fun onPrintOrReprintLocal(tx: LocalTransactionEntity) {
        val context = appContext ?: return
        val current = _uiState.value
        if (current.isPrintingReceipt) return
        val targets =
            current.printerProfiles
                .filter { it.isEnabled && it.address.isNotBlank() && it.role != PrinterRole.KITCHEN }
                .ifEmpty { current.printerProfiles.filter { it.isEnabled && it.address.isNotBlank() } }
        if (targets.isEmpty()) {
            emitMessage("Atur minimal satu printer di menu Pengaturan terlebih dahulu.", isError = true)
            return
        }
        _uiState.update { it.copy(isPrintingReceipt = true) }
        viewModelScope.launch {
            var proLogoBitmap: Bitmap? = null
            var watermarkBitmap: Bitmap? = null
            try {
                val items = withContext(Dispatchers.IO) { localTransactionDao?.getItemsForTransaction(tx.id).orEmpty() }
                proLogoBitmap = withContext(Dispatchers.IO) { ReceiptLogoCache.decodeCachedLogoBitmap(context) }
                watermarkBitmap = withContext(Dispatchers.IO) { decodeWatermarkBitmap(context) }
                val isReprint = tx.receiptPrintedAtMs != null
                val reprintNum = if (isReprint) tx.reprintCount + 1 else 0
                val change = (tx.cashReceivedRupiah - tx.totalRupiah).coerceAtLeast(0L)
                val printData =
                    ReceiptPrintData(
                        transactionId = tx.id,
                        shortCode = tx.shortCode,
                        businessName = current.businessName,
                        outletName = current.outletName,
                        cashierName = tx.staffName,
                        customerName = tx.customerName,
                        issuedAtMs = tx.clientCreatedAtMs,
                        lines =
                            items.map { item ->
                                ReceiptLineData(
                                    productName = item.productName,
                                    quantity = item.quantity,
                                    unitPriceRupiah = item.unitPriceRupiah,
                                    discountRupiah = item.discountRupiah,
                                )
                            },
                        subtotalRupiah = tx.subtotalRupiah,
                        discountRupiah = tx.discountRupiah,
                        totalRupiah = tx.totalRupiah,
                        paymentSummary = tx.paymentMethod,
                        cashReceivedRupiah = tx.cashReceivedRupiah,
                        changeRupiah = change,
                        openCashDrawer = !isReprint && tx.paymentMethod == "CASH",
                        reprintNumber = reprintNum,
                    )
                val report =
                    ThermalPrinterManager.printToAllEnabled(context, targets) { profile ->
                        EscPosReceiptBuilder.buildTransactionReceiptBytes(
                            data = printData.copy(openCashDrawer = printData.openCashDrawer && profile.isPrimary),
                            paperWidthMm = profile.paperWidthMm,
                            fontDensity = profile.fontDensity,
                            copies = profile.copies,
                            receiptConfig = current.receiptConfig,
                            outletAddress = current.outletAddress,
                            proLogoBitmap = proLogoBitmap,
                            watermarkBitmap = watermarkBitmap,
                        )
                    }
                if (report.anySuccess) {
                    withContext(Dispatchers.IO) {
                        localTransactionDao?.recordReceiptPrinted(tx.id, System.currentTimeMillis())
                    }
                    if (isReprint) {
                        SecurityEventLogger.log(
                            context = context,
                            eventType = PosSecurityEventType.RECEIPT_REPRINTED,
                            severity = "INFO",
                            shiftId = current.activeShift?.shiftId,
                            staffId = current.activeShift?.staffId,
                            details =
                                mapOf(
                                    "transaction_id" to tx.id,
                                    "short_code" to tx.shortCode,
                                    "reprint_number" to reprintNum,
                                ),
                            masterDataVersion = current.masterDataVersion,
                        )
                    }
                    refreshLocalHistoryIfAllScope()
                    emitMessage(if (isReprint) "Cetak ulang #$reprintNum berhasil." else "Struk ${tx.shortCode} dicetak.")
                }
                if (report.failures.isNotEmpty()) {
                    emitMessage("Printer gagal: ${report.summaryErrorMessage}", isError = true)
                }
            } finally {
                _uiState.update { it.copy(isPrintingReceipt = false) }
                proLogoBitmap?.recycle()
                watermarkBitmap?.recycle()
            }
        }
    }

    fun onStartReturnLocal(tx: LocalTransactionEntity) {
        val terminal = _uiState.value.terminal
        viewModelScope.launch {
            val localItems = withContext(Dispatchers.IO) { localTransactionDao?.getItemsForTransaction(tx.id).orEmpty() }
            if (terminal != null) {
                when (val res = PosTransactionsApi.fetchReturnableItems(BuildConfig.API_BASE_URL, terminal.deviceToken, tx.id)) {
                    is ReturnableFetchResult.Success -> {
                        if (!res.data.eligible) {
                            emitMessage(res.data.reason.ifBlank { "Transaksi belum memenuhi syarat retur (pastikan struk telah dicetak)." }, isError = true)
                            return@launch
                        }
                        val nameByItemId = localItems.associate { it.id to it.productName }
                        val draftItems =
                            res.data.items.filter { it.returnable > 0 }.map { rItem ->
                                ReturnDraftItem(
                                    transactionItemId = rItem.transactionItemId,
                                    productId = rItem.productId,
                                    productName = nameByItemId[rItem.transactionItemId] ?: "Produk #${rItem.productId.take(6)}",
                                    maxReturnable = rItem.returnable,
                                    unitPriceRupiah = rItem.unitPriceRupiah,
                                )
                            }
                        if (draftItems.isEmpty()) {
                            emitMessage("Seluruh item transaksi ${tx.shortCode} sudah diretur.", isError = true)
                            return@launch
                        }
                        _uiState.update {
                            it.copy(
                                isHistorySheetOpen = false,
                                pendingSupervisorAuth =
                                    PendingSupervisorAuth.EnterReturnMode(
                                        target = ReturnDraftTarget(tx.id, tx.shortCode, draftItems),
                                        requireSupervisor = _uiState.value.requireSupervisorForReturn,
                                    ),
                            )
                        }
                        requestSupervisorApprovalForEnterReturn(
                            ReturnDraftTarget(tx.id, tx.shortCode, draftItems),
                            _uiState.value.requireSupervisorForReturn,
                        )
                        return@launch
                    }
                    is ReturnableFetchResult.Failure -> Unit // Offline fallback below
                }
            }

            // Offline fallback using local SQLCipher items if already printed
            if (tx.receiptPrintedAtMs == null) {
                emitMessage("Struk belum tercetak. Cetak struk terlebih dahulu untuk memproses retur.", isError = true)
                return@launch
            }
            val draftItems =
                localItems
                    .filter { it.quantity - it.returnedQuantity > 0 && !it.productId.isNullOrBlank() }
                    .map { item ->
                        ReturnDraftItem(
                            transactionItemId = item.id,
                            productId = item.productId.orEmpty(),
                            productName = item.productName,
                            maxReturnable = item.quantity - item.returnedQuantity,
                            unitPriceRupiah = item.unitPriceRupiah,
                        )
                    }
            if (draftItems.isEmpty()) {
                emitMessage("Tidak ada sisa item untuk diretur pada ${tx.shortCode}.", isError = true)
                return@launch
            }
            _uiState.update { it.copy(isHistorySheetOpen = false) }
            requestSupervisorApprovalForEnterReturn(
                ReturnDraftTarget(tx.id, tx.shortCode, draftItems),
                _uiState.value.requireSupervisorForReturn,
            )
        }
    }

    fun onStartReturnServer(tx: LookupTransactionDetail) {
        val terminal = _uiState.value.terminal ?: return
        viewModelScope.launch {
            when (val res = PosTransactionsApi.fetchReturnableItems(BuildConfig.API_BASE_URL, terminal.deviceToken, tx.id)) {
                is ReturnableFetchResult.Success -> {
                    if (!res.data.eligible) {
                        emitMessage(res.data.reason.ifBlank { "Transaksi tidak memenuhi syarat retur." }, isError = true)
                        return@launch
                    }
                    val names = tx.items.associate { it.id to it.productName }
                    val draftItems =
                        res.data.items.filter { it.returnable > 0 }.map { rItem ->
                            ReturnDraftItem(
                                transactionItemId = rItem.transactionItemId,
                                productId = rItem.productId,
                                productName = names[rItem.transactionItemId] ?: "Produk #${rItem.productId.take(6)}",
                                maxReturnable = rItem.returnable,
                                unitPriceRupiah = rItem.unitPriceRupiah,
                            )
                        }
                    if (draftItems.isEmpty()) {
                        emitMessage("Seluruh item sudah habis diretur.", isError = true)
                        return@launch
                    }
                    _uiState.update { it.copy(isHistorySheetOpen = false) }
                    requestSupervisorApprovalForEnterReturn(
                        ReturnDraftTarget(tx.id, tx.shortCode, draftItems),
                        _uiState.value.requireSupervisorForReturn,
                    )
                }
                is ReturnableFetchResult.Failure -> emitMessage(res.message, isError = true)
            }
        }
    }

    private fun requestSupervisorApprovalForEnterReturn(
        target: ReturnDraftTarget,
        requireSupervisor: Boolean,
    ) {
        requestSupervisorApproval(
            PendingSupervisorAuth.EnterReturnMode(
                target = target,
                requireSupervisor = requireSupervisor,
            ),
        )
    }

    private fun enterReturnModeWithTarget(
        target: ReturnDraftTarget,
        authorizedBy: String?,
        reviewStatus: String,
    ) {
        val lines =
            target.items.map { item ->
                ReturnCartLine(
                    transactionItemId = item.transactionItemId,
                    productId = item.productId,
                    productName = item.productName,
                    maxReturnable = item.maxReturnable,
                    quantity = item.maxReturnable,
                    unitPriceRupiah = item.unitPriceRupiah,
                    restock = true,
                )
            }
        _uiState.update {
            it.copy(
                registerMode = RegisterMode.RETURN,
                returnTargetTxId = target.transactionId,
                returnShortCode = target.shortCode,
                returnItems = lines,
                returnReasonCode = "DEFECTIVE",
                returnRefundMethod = "CASH",
                returnNotes = "",
                returnAuthorizedBy = authorizedBy,
                returnReviewStatus = reviewStatus,
            )
        }
        emitMessage("Mode Retur ${target.shortCode} aktif: sesuaikan qty/status lalu selesaikan cetak struk.")
    }

    fun onIncreaseReturnQty(txItemId: String) {
        _uiState.update { cur ->
            cur.copy(
                returnItems =
                    cur.returnItems.map { r ->
                        if (r.transactionItemId == txItemId && r.quantity < r.maxReturnable) r.copy(quantity = r.quantity + 1) else r
                    },
            )
        }
    }

    fun onDecreaseReturnQty(txItemId: String) {
        _uiState.update { cur ->
            cur.copy(
                returnItems =
                    cur.returnItems.map { r ->
                        if (r.transactionItemId == txItemId && r.quantity > 0) r.copy(quantity = r.quantity - 1) else r
                    },
            )
        }
    }

    fun onToggleReturnRestock(txItemId: String) {
        _uiState.update { cur ->
            cur.copy(
                returnItems =
                    cur.returnItems.map { r ->
                        if (r.transactionItemId == txItemId) r.copy(restock = !r.restock) else r
                    },
            )
        }
    }

    fun onSelectReturnReason(code: String) = _uiState.update { it.copy(returnReasonCode = code) }

    fun onSelectReturnRefundMethod(method: String) = _uiState.update { it.copy(returnRefundMethod = method) }

    fun onConfirmReturnModeTransaction() {
        if (isSubmittingReturn) return
        val current = _uiState.value
        if (current.registerMode != RegisterMode.RETURN) return
        val selected = current.returnItems.filter { it.quantity > 0 }
        if (selected.isEmpty()) {
            emitMessage("Pilih minimal 1 barang yang ingin diretur.", isError = true)
            return
        }
        val isFull = current.returnItems.all { it.quantity == it.maxReturnable }
        val target =
            ReturnDraftTarget(
                transactionId = current.returnTargetTxId,
                shortCode = current.returnShortCode,
                items =
                    current.returnItems.map {
                        ReturnDraftItem(it.transactionItemId, it.productId, it.productName, it.maxReturnable, it.unitPriceRupiah)
                    },
            )
        executeReturn(
            target = target,
            returnType = if (isFull) "FULL" else "PARTIAL",
            refundMethod = current.returnRefundMethod,
            reasonCode = current.returnReasonCode,
            notes = current.returnNotes,
            items =
                selected.map {
                    ReturnSubmitItem(
                        transactionItemId = it.transactionItemId,
                        productId = it.productId,
                        quantity = it.quantity,
                        unitPriceRupiah = it.unitPriceRupiah,
                        restock = it.restock,
                        wasteReasonCode = if (it.restock) null else it.wasteReasonCode,
                    )
                },
            authorizedBy = current.returnAuthorizedBy,
            reviewStatus = current.returnReviewStatus,
            receiptLineNames = selected.associate { it.transactionItemId to it.productName },
        )
        _uiState.update {
            it.copy(
                registerMode = RegisterMode.NORMAL,
                returnItems = emptyList(),
                returnTargetTxId = "",
                returnShortCode = "",
                returnAuthorizedBy = null,
                returnReviewStatus = "NONE",
            )
        }
    }

    fun onDismissReturnSheet() = _uiState.update { it.copy(pendingReturnTarget = null) }

    fun onSubmitReturn(
        returnType: String,
        refundMethod: String,
        reasonCode: String,
        notes: String,
        items: List<ReturnSubmitItem>,
    ) {
        val current = _uiState.value
        val target = current.pendingReturnTarget ?: return
        _uiState.update { it.copy(pendingReturnTarget = null) }
        if (current.requireSupervisorForReturn) {
            requestSupervisorApproval(
                PendingSupervisorAuth.ReturnApproval(
                    target = target,
                    returnType = returnType,
                    refundMethod = refundMethod,
                    reasonCode = reasonCode,
                    notes = notes,
                    items = items,
                ),
            )
        } else {
            executeReturn(target, returnType, refundMethod, reasonCode, notes, items, authorizedBy = null)
        }
    }

    private fun executeReturn(
        target: ReturnDraftTarget,
        returnType: String,
        refundMethod: String,
        reasonCode: String,
        notes: String,
        items: List<ReturnSubmitItem>,
        authorizedBy: String?,
        reviewStatus: String = if (authorizedBy != null) "APPROVED_LOCAL" else "NONE",
        receiptLineNames: Map<String, String> = emptyMap(),
    ) {
        if (isSubmittingReturn) return
        val current = _uiState.value
        val context = appContext ?: return
        val shift = current.activeShift ?: return
        isSubmittingReturn = true
        viewModelScope.launch {
            try {
                val deviceId = resolveDeviceId(context)
                val nowMs = System.currentTimeMillis()
                val returnId = UUID.randomUUID().toString()
                val refundAmount = items.sumOf { it.quantity * it.unitPriceRupiah }
                val returnShortCode = "RTN-${target.shortCode.takeLast(8)}"

                val payload =
                    buildReturnPayloadJson(
                        returnId = returnId,
                        originalTransactionId = target.transactionId,
                        shiftId = shift.shiftId.ifBlank { UUID.randomUUID().toString() },
                        deviceId = deviceId,
                        staffId = shift.staffId,
                        authorizedBy = authorizedBy,
                        returnType = returnType,
                        refundMethod = refundMethod,
                        refundAmountRupiah = refundAmount,
                        reasonCode = reasonCode,
                        reasonNotes = notes,
                        shortCode = returnShortCode,
                        receiptPrinted = false,
                        reviewStatus = reviewStatus,
                        items =
                            items.map {
                                ReturnItemInput(
                                    id = UUID.randomUUID().toString(),
                                    transactionItemId = it.transactionItemId,
                                    productId = it.productId,
                                    quantity = it.quantity,
                                    unitPriceRupiah = it.unitPriceRupiah,
                                    restock = it.restock,
                                    wasteReasonCode = it.wasteReasonCode,
                                )
                            },
                        nowMs = nowMs,
                    )
                OutboxSyncWorker.enqueueAndSchedule(
                    context,
                    OutboxEntityType.RETURN,
                    returnId,
                    payload,
                    current.masterDataVersion,
                )
                withContext(Dispatchers.IO) {
                    items.forEach { localTransactionDao?.addReturnedQuantity(it.transactionItemId, it.quantity) }
                    localTransactionDao?.updateReturnState(
                        target.transactionId,
                        if (returnType == "FULL") "FULL" else "PARTIAL",
                    )
                }
                refreshLocalHistoryIfAllScope()

                val returnTargets =
                    current.printerProfiles.filter { it.role != PrinterRole.KITCHEN }.ifEmpty { current.printerProfiles }
                val returnReport =
                    ThermalPrinterManager.printToAllEnabled(context, returnTargets) { profile ->
                        EscPosReceiptBuilder.buildReturnReceiptBytes(
                            returnId = returnId,
                            shortCode = returnShortCode,
                            originalShortCode = target.shortCode,
                            outletName = current.outletName,
                            cashierName = shift.staffName,
                            refundMethod = refundMethod,
                            reasonCode = reasonCode,
                            lines =
                                items.map {
                                    ReceiptLineData(
                                        productName = receiptLineNames[it.transactionItemId] ?: "Produk",
                                        quantity = it.quantity,
                                        unitPriceRupiah = it.unitPriceRupiah,
                                    )
                                },
                            totalRefundRupiah = refundAmount,
                            paperWidthMm = profile.paperWidthMm,
                        )
                    }
                if (returnReport.failures.isNotEmpty()) {
                    emitMessage("Retur tersimpan, sebagian printer gagal: ${returnReport.summaryErrorMessage}", isError = true)
                }

                emitMessage("Retur $returnShortCode (-Rp ${formatRupiahNumber(refundAmount)}) selesai diproses.")
            } finally {
                isSubmittingReturn = false
            }
        }
    }

    private fun requestSupervisorApproval(auth: PendingSupervisorAuth) {
        viewModelScope.launch {
            val staffs = withContext(Dispatchers.IO) { catalogDao?.getAllStaffs().orEmpty() }
            val eligible =
                staffs.filter { s ->
                    s.permissionsCsv.split(',').any { it.trim().equals(auth.requiredPermission, ignoreCase = true) } ||
                        s.role.equals("SUPERVISOR", ignoreCase = true) ||
                        s.role.equals("MANAGER", ignoreCase = true) ||
                        s.role.equals("ADMIN", ignoreCase = true)
                }
            _uiState.update {
                it.copy(
                    supervisorCandidates = eligible,
                    pendingSupervisorAuth = auth,
                    isVerifyingSupervisor = false,
                )
            }
        }
    }

    fun onDismissSupervisorAuth() = _uiState.update { it.copy(pendingSupervisorAuth = null, isVerifyingSupervisor = false) }

    fun onVerifySupervisorPin(
        staffId: String,
        pin: String,
    ) {
        val auth = _uiState.value.pendingSupervisorAuth ?: return
        val supervisor = _uiState.value.supervisorCandidates.firstOrNull { it.id == staffId } ?: return
        if (_uiState.value.isVerifyingSupervisor) return
        _uiState.update { it.copy(isVerifyingSupervisor = true) }
        viewModelScope.launch {
            val ok = verifyStaffPin(pin, supervisor.pinHash)
            if (!ok) {
                val errAuth =
                    when (auth) {
                        is PendingSupervisorAuth.VoidApproval -> auth.copy(errorMessage = "PIN supervisor salah.")
                        is PendingSupervisorAuth.ReturnApproval -> auth.copy(errorMessage = "PIN supervisor salah.")
                        is PendingSupervisorAuth.EnterReturnMode -> auth.copy(errorMessage = "PIN supervisor salah.")
                    }
                _uiState.update { it.copy(isVerifyingSupervisor = false, pendingSupervisorAuth = errAuth) }
                return@launch
            }
            _uiState.update { it.copy(isVerifyingSupervisor = false, pendingSupervisorAuth = null) }
            when (auth) {
                is PendingSupervisorAuth.VoidApproval ->
                    executeVoid(auth.target, auth.reasonCode, auth.reasonNotes, authorizedBy = supervisor.id, reviewStatus = "APPROVED_LOCAL")
                is PendingSupervisorAuth.ReturnApproval ->
                    executeReturn(auth.target, auth.returnType, auth.refundMethod, auth.reasonCode, auth.notes, auth.items, authorizedBy = supervisor.id, reviewStatus = "APPROVED_LOCAL")
                is PendingSupervisorAuth.EnterReturnMode ->
                    enterReturnModeWithTarget(auth.target, authorizedBy = supervisor.id, reviewStatus = "APPROVED_LOCAL")
            }
        }
    }

    fun onFallbackWithCashierPin(cashierPin: String) {
        val current = _uiState.value
        val auth = current.pendingSupervisorAuth ?: return
        val shift = current.activeShift ?: return
        val context = appContext ?: return
        if (current.isVerifyingSupervisor) return
        _uiState.update { it.copy(isVerifyingSupervisor = true) }
        viewModelScope.launch {
            val staffs = withContext(Dispatchers.IO) { catalogDao?.getAllStaffs().orEmpty() }
            val activeStaff = staffs.firstOrNull { it.id == shift.staffId }
            val ok = activeStaff != null && verifyStaffPin(cashierPin, activeStaff.pinHash)
            if (!ok) {
                val errAuth =
                    when (auth) {
                        is PendingSupervisorAuth.VoidApproval -> auth.copy(errorMessage = "PIN kasir aktif salah.")
                        is PendingSupervisorAuth.ReturnApproval -> auth.copy(errorMessage = "PIN kasir aktif salah.")
                        is PendingSupervisorAuth.EnterReturnMode -> auth.copy(errorMessage = "PIN kasir aktif salah.")
                    }
                _uiState.update { it.copy(isVerifyingSupervisor = false, pendingSupervisorAuth = errAuth) }
                return@launch
            }

            SecurityEventLogger.log(
                context = context,
                eventType = PosSecurityEventType.SELF_OVERRIDE_REVIEW,
                severity = "WARN",
                shiftId = shift.shiftId,
                staffId = shift.staffId,
                details = mapOf("action" to auth.title, "subtitle" to auth.subtitle),
                masterDataVersion = current.masterDataVersion,
                reviewStatus = "NEEDS_REVIEW",
            )

            _uiState.update { it.copy(isVerifyingSupervisor = false, pendingSupervisorAuth = null) }
            when (auth) {
                is PendingSupervisorAuth.VoidApproval ->
                    executeVoid(auth.target, auth.reasonCode, auth.reasonNotes, authorizedBy = null, reviewStatus = "NEEDS_REVIEW")
                is PendingSupervisorAuth.ReturnApproval ->
                    executeReturn(auth.target, auth.returnType, auth.refundMethod, auth.reasonCode, auth.notes, auth.items, authorizedBy = null, reviewStatus = "NEEDS_REVIEW")
                is PendingSupervisorAuth.EnterReturnMode ->
                    enterReturnModeWithTarget(auth.target, authorizedBy = null, reviewStatus = "NEEDS_REVIEW")
            }
        }
    }

    private suspend fun resolveDeviceId(context: Context): String =
        cachedDeviceId.ifBlank {
            withContext(Dispatchers.IO) { TerminalStorage(context).getOrCreateDeviceId() }.also { cachedDeviceId = it }
        }

    fun onOpenDiscountSheet() = _uiState.update { it.copy(isDiscountSheetOpen = true) }

    fun onApplyDiscount(percent: Int, nominalRupiah: Long) {
        _uiState.update {
            it.copy(
                discountPercent = percent.coerceIn(0, 100),
                discountNominalRupiah = nominalRupiah.coerceAtLeast(0L),
                isDiscountSheetOpen = false,
            )
        }
        emitMessage("Diskon diterapkan.")
    }

    fun onDismissDiscountSheet() = _uiState.update { it.copy(isDiscountSheetOpen = false) }

    fun onOpenPaymentSheet() {
        val current = _uiState.value
        if (current.cart.items.isEmpty()) {
            emitMessage("Pilih produk terlebih dahulu sebelum membayar.", isError = true)
            return
        }
        val txId = current.pendingTransactionId?.takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString()
        val shortCode =
            current.pendingShortCode.ifBlank {
                generateReceiptShortCode(txId, System.currentTimeMillis(), current.receiptConfig.prefix)
            }
        _uiState.update {
            it.copy(
                isPaymentSheetOpen = true,
                pendingTransactionId = txId,
                pendingShortCode = shortCode,
            )
        }
    }

    fun onDismissPaymentSheet() {
        val current = _uiState.value
        val activeIntent = current.dynamicQris.intent
        val term = current.terminal
        dynamicQrisCreateJob?.cancel()
        dynamicQrisCreateJob = null
        stopDynamicQrisLoops()
        if (activeIntent != null && activeIntent.status.equals("PENDING", ignoreCase = true) && term != null) {
            viewModelScope.launch(Dispatchers.IO) {
                PosQrisPaymentApi.cancelQrisIntent(
                    baseUrl = BuildConfig.API_BASE_URL,
                    deviceToken = term.deviceToken,
                    intentId = activeIntent.id,
                )
            }
        }
        _uiState.update {
            it.copy(
                isPaymentSheetOpen = false,
                dynamicQris = DynamicQrisUiState(),
                pendingTransactionId = null,
                pendingShortCode = "",
            )
        }
    }

    fun onStartDynamicQris() {
        val current = _uiState.value
        if (current.dynamicQris.isCreating || current.isProcessingPayment) return
        val term = current.terminal ?: return
        val shift = current.activeShift ?: return
        val grandTotal = current.grandTotalRupiah
        if (current.cart.items.isEmpty() || grandTotal <= 0L) {
            emitMessage("Nominal pembayaran harus lebih dari Rp 0.", isError = true)
            return
        }
        if (!current.isOnline) {
            emitMessage("Perangkat sedang offline. Gunakan pencatatan QRIS manual.", isError = true)
            return
        }

        dynamicQrisCreateJob?.cancel()
        dynamicQrisCreateJob = null
        stopDynamicQrisLoops()
        val txId = current.pendingTransactionId?.takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString()
        val shortCode =
            current.pendingShortCode.ifBlank {
                generateReceiptShortCode(txId, System.currentTimeMillis(), current.receiptConfig.prefix)
            }
        _uiState.update {
            it.copy(
                pendingTransactionId = txId,
                pendingShortCode = shortCode,
                dynamicQris = DynamicQrisUiState(isOpen = true, isCreating = true),
            )
        }

        dynamicQrisCreateJob =
            viewModelScope.launch {
                try {
                    when (
                        val res =
                            PosQrisPaymentApi.createQrisIntent(
                                baseUrl = BuildConfig.API_BASE_URL,
                                deviceToken = term.deviceToken,
                                amountRupiah = grandTotal,
                                shiftId = shift.shiftId,
                                transactionId = txId,
                                expiryMinutes = 15,
                            )
                    ) {
                        is PosQrisApiResult.Success -> applyDynamicQrisIntent(res.intent, startLoops = true)
                        is PosQrisApiResult.Failure -> {
                            _uiState.update {
                                it.copy(dynamicQris = it.dynamicQris.copy(isCreating = false, errorMessage = res.message))
                            }
                        }
                        PosQrisApiResult.Unreachable -> {
                            _uiState.update {
                                it.copy(
                                    dynamicQris =
                                        it.dynamicQris.copy(
                                            isCreating = false,
                                            errorMessage = "Server pembayaran tidak terjangkau. Coba lagi atau gunakan QRIS manual.",
                                        ),
                                )
                            }
                        }
                    }
                } finally {
                    if (dynamicQrisCreateJob === coroutineContext[Job]) {
                        dynamicQrisCreateJob = null
                    }
                }
            }
    }

    fun onCheckDynamicQrisStatus() {
        viewModelScope.launch { checkDynamicQrisStatus(silent = false) }
    }

    fun onPrintDynamicQrisSlip() {
        val context = appContext ?: return
        val current = _uiState.value
        val intent = current.dynamicQris.intent ?: return
        if (current.dynamicQris.isPrintingQr) return
        val targets =
            current.printerProfiles
                .filter { it.isEnabled && it.address.isNotBlank() && it.role != PrinterRole.KITCHEN }
                .ifEmpty { current.printerProfiles.filter { it.isEnabled && it.address.isNotBlank() } }
        if (targets.isEmpty()) {
            emitMessage("Atur minimal satu printer di menu Pengaturan terlebih dahulu.", isError = true)
            return
        }
        _uiState.update { it.copy(dynamicQris = it.dynamicQris.copy(isPrintingQr = true)) }
        viewModelScope.launch {
            var qrBitmap: Bitmap? = null
            try {
                qrBitmap = withContext(Dispatchers.IO) { QrBitmapEncoder.encode(intent.qrPayload, 384) }
                val amountRupiah = intent.amountRupiah.takeIf { it > 0L } ?: current.grandTotalRupiah
                val report =
                    ThermalPrinterManager.printToAllEnabled(context, targets) { profile ->
                        EscPosReceiptBuilder.buildQrisPaymentSlipBytes(
                            outletName = current.outletName.ifBlank { current.businessName },
                            amountRupiah = amountRupiah,
                            provider = intent.provider,
                            qrPayload = intent.qrPayload,
                            qrBitmap = qrBitmap,
                            paperWidthChars = if (profile.paperWidthMm >= 80) 48 else 32,
                        )
                    }
                if (report.anySuccess) {
                    emitMessage("Slip QRIS berhasil dicetak.")
                } else {
                    emitMessage(report.summaryErrorMessage.ifBlank { "Gagal mencetak slip QRIS." }, isError = true)
                }
            } finally {
                qrBitmap?.recycle()
                _uiState.update { it.copy(dynamicQris = it.dynamicQris.copy(isPrintingQr = false)) }
            }
        }
    }

    fun onCancelDynamicQris() {
        val current = _uiState.value
        val intent = current.dynamicQris.intent
        val term = current.terminal
        dynamicQrisCreateJob?.cancel()
        dynamicQrisCreateJob = null
        stopDynamicQrisLoops()
        _uiState.update { it.copy(dynamicQris = DynamicQrisUiState()) }
        if (intent != null && intent.status.equals("PENDING", ignoreCase = true) && term != null) {
            viewModelScope.launch(Dispatchers.IO) {
                PosQrisPaymentApi.cancelQrisIntent(
                    baseUrl = BuildConfig.API_BASE_URL,
                    deviceToken = term.deviceToken,
                    intentId = intent.id,
                )
            }
            emitMessage("Pembayaran QRIS dibatalkan.")
        }
    }

    fun onDismissDynamicQris() {
        dynamicQrisCreateJob?.cancel()
        dynamicQrisCreateJob = null
        stopDynamicQrisLoops()
        _uiState.update { it.copy(dynamicQris = DynamicQrisUiState()) }
    }

    private suspend fun checkDynamicQrisStatus(silent: Boolean) {
        val current = _uiState.value
        val intent = current.dynamicQris.intent ?: return
        val term = current.terminal ?: return
        if (!current.dynamicQris.isOpen) return

        when (val res = PosQrisPaymentApi.pollQrisIntent(BuildConfig.API_BASE_URL, term.deviceToken, intent.id)) {
            is PosQrisApiResult.Success -> {
                applyDynamicQrisIntent(res.intent, startLoops = false)
                if (!silent && res.intent.status.equals("PENDING", ignoreCase = true)) {
                    emitMessage("Pembayaran QRIS masih menunggu konfirmasi pelanggan.")
                }
            }
            is PosQrisApiResult.Failure -> {
                if (!silent) {
                    _uiState.update { it.copy(dynamicQris = it.dynamicQris.copy(errorMessage = res.message)) }
                }
            }
            PosQrisApiResult.Unreachable -> {
                if (!silent) {
                    _uiState.update {
                        it.copy(
                            dynamicQris =
                                it.dynamicQris.copy(
                                    errorMessage = "Tidak dapat terhubung ke server untuk memeriksa status QRIS.",
                                ),
                        )
                    }
                }
            }
        }
    }

    private fun applyDynamicQrisIntent(
        intent: PosQrisIntentDto,
        startLoops: Boolean,
    ) {
        val status = intent.status.uppercase(Locale.US)
        if (status == "PAID") {
            stopDynamicQrisLoops()
            val grandTotal = _uiState.value.grandTotalRupiah
            _uiState.update { it.copy(dynamicQris = DynamicQrisUiState()) }
            emitMessage("Pembayaran QRIS berhasil diterima!")
            onConfirmCheckout(
                tenders =
                    listOf(
                        CheckoutTenderLine(
                            method = "QRIS",
                            amountRupiah = grandTotal,
                            traceNumber = intent.gatewayReference,
                        ),
                    ),
            )
            return
        }

        if (status == "EXPIRED" || status == "CANCELLED") {
            stopDynamicQrisLoops()
            _uiState.update {
                it.copy(
                    dynamicQris =
                        it.dynamicQris.copy(
                            isCreating = false,
                            intent = intent,
                            remainingSeconds = 0L,
                            errorMessage = null,
                        ),
                )
            }
            return
        }

        val expiresAtMs = parseIso8601EpochMs(intent.expiresAtIso) ?: (System.currentTimeMillis() + 15L * 60_000L)
        val remaining = ((expiresAtMs - System.currentTimeMillis()) / 1000L).coerceAtLeast(0L)
        _uiState.update {
            it.copy(
                dynamicQris =
                    it.dynamicQris.copy(
                        isOpen = true,
                        isCreating = false,
                        intent = intent,
                        errorMessage = null,
                        remainingSeconds = remaining,
                    ),
            )
        }
        if (startLoops) {
            startDynamicQrisLoops(intent.id, expiresAtMs)
        }
    }

    private fun startDynamicQrisLoops(
        intentId: String,
        expiresAtEpochMs: Long,
    ) {
        stopDynamicQrisLoops()
        dynamicQrisTimerJob =
            viewModelScope.launch {
                while (true) {
                    val state = _uiState.value.dynamicQris
                    val active = state.intent
                    if (!state.isOpen || active?.id != intentId || !active.status.equals("PENDING", ignoreCase = true)) {
                        break
                    }
                    val remaining = ((expiresAtEpochMs - System.currentTimeMillis()) / 1000L).coerceAtLeast(0L)
                    if (remaining != state.remainingSeconds) {
                        _uiState.update { it.copy(dynamicQris = it.dynamicQris.copy(remainingSeconds = remaining)) }
                    }
                    if (remaining <= 0L) {
                        checkDynamicQrisStatus(silent = true)
                        val afterPoll = _uiState.value.dynamicQris.intent
                        if (afterPoll?.id == intentId && afterPoll.status.equals("PENDING", ignoreCase = true)) {
                            _uiState.update {
                                it.copy(
                                    dynamicQris =
                                        it.dynamicQris.copy(
                                            intent = afterPoll.copy(status = "EXPIRED"),
                                            remainingSeconds = 0L,
                                        ),
                                )
                            }
                            stopDynamicQrisLoops()
                        }
                        break
                    }
                    delay(1_000L)
                }
            }
        dynamicQrisPollJob =
            viewModelScope.launch {
                while (true) {
                    delay(3_000L)
                    val state = _uiState.value.dynamicQris
                    val active = state.intent
                    if (!state.isOpen || active?.id != intentId || !active.status.equals("PENDING", ignoreCase = true)) {
                        break
                    }
                    checkDynamicQrisStatus(silent = true)
                }
            }
    }

    private fun stopDynamicQrisLoops() {
        dynamicQrisPollJob?.cancel()
        dynamicQrisPollJob = null
        dynamicQrisTimerJob?.cancel()
        dynamicQrisTimerJob = null
    }

    private fun parseIso8601EpochMs(iso: String): Long? {
        val raw = iso.trim()
        if (raw.length < 19) return null
        val base = raw.substring(0, 19)
        val suffix = raw.substring(19)
        val parser =
            SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
        val utcMs =
            try {
                parser.parse(base)?.time
            } catch (_: ParseException) {
                null
            } ?: return null
        val tzPart = suffix.dropWhile { it == '.' || it.isDigit() }
        if (tzPart.isEmpty() || tzPart.equals("Z", ignoreCase = true)) return utcMs
        val sign =
            when (tzPart.firstOrNull()) {
                '+' -> 1
                '-' -> -1
                else -> return utcMs
            }
        val digits = tzPart.drop(1).filter(Char::isDigit)
        if (digits.length < 4) return utcMs
        val offsetHours = digits.substring(0, 2).toLongOrNull() ?: return utcMs
        val offsetMinutes = digits.substring(2, 4).toLongOrNull() ?: return utcMs
        return utcMs - sign * ((offsetHours * 60L + offsetMinutes) * 60_000L)
    }

    fun onConfirmCheckout(tenders: List<CheckoutTenderLine>) {
        val current = _uiState.value
        val items = current.cart.items
        if (items.isEmpty() || tenders.isEmpty() || current.isProcessingPayment) return
        val context = appContext ?: return
        val shift = current.activeShift ?: return

        stopDynamicQrisLoops()
        _uiState.update { it.copy(isProcessingPayment = true, dynamicQris = DynamicQrisUiState()) }
        viewModelScope.launch {
            try {
            val transactionId = current.pendingTransactionId?.takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString()
            val nowMs = System.currentTimeMillis()
            val shortCode =
                current.pendingShortCode.ifBlank {
                    generateReceiptShortCode(transactionId, nowMs, current.receiptConfig.prefix)
                }
            val totalRupiah = current.grandTotalRupiah
            val shiftId = shift.shiftId.ifBlank { UUID.randomUUID().toString() }
            val deviceId =
                cachedDeviceId.ifBlank {
                    withContext(Dispatchers.IO) { TerminalStorage(context).getOrCreateDeviceId() }.also {
                        cachedDeviceId = it
                    }
                }
            val masterVersion = current.masterDataVersion

            val tenderInputs =
                tenders.mapIndexed { idx, t ->
                    TenderInput(
                        id = UUID.randomUUID().toString(),
                        sequence = idx + 1,
                        method = t.method,
                        amountRupiah = t.amountRupiah,
                        traceNumber = t.traceNumber.ifBlank { null },
                        cardLast4 = t.cardLast4.ifBlank { null },
                    )
                }
            val summaryMethod =
                when {
                    tenderInputs.size > 1 -> "SPLIT"
                    tenderInputs.size == 1 -> tenderInputs.first().method
                    else -> "CASH"
                }

            val wireItems = ArrayList<TxItemWireInput>(items.size)
            val localItems = ArrayList<LocalTransactionItemEntity>(items.size)
            val promosWire = ArrayList<TxPromoWireInput>()

            for (applied in current.promoEvaluation.appliedPromos) {
                promosWire.add(
                    TxPromoWireInput(
                        id = UUID.randomUUID().toString(),
                        promoId = applied.promoId,
                        packageId = null,
                        type = applied.type,
                        code = applied.code,
                        name = applied.name,
                        ruleSnapshotJson = applied.ruleSnapshotJson.ifBlank { "{}" },
                        discountRupiah = applied.discountRupiah,
                        applications = applied.applications,
                    ),
                )
            }

            val pkgById = cachedPackages.associateBy { it.id }
            val pkgItemsByPkgId = cachedPackageItems.groupBy { it.packageId }

            for (line in items) {
                val pkgId = line.packageId
                if (pkgId != null) {
                    val headerId = UUID.randomUUID().toString()
                    wireItems.add(
                        TxItemWireInput(
                            id = headerId,
                            productId = null,
                            quantity = line.quantity,
                            unitPriceRupiah = line.unitPriceRupiah,
                            packageId = pkgId,
                            parentItemId = null,
                        ),
                    )
                    val pkgComponents = pkgItemsByPkgId[pkgId].orEmpty()
                    for (comp in pkgComponents) {
                        wireItems.add(
                            TxItemWireInput(
                                id = UUID.randomUUID().toString(),
                                productId = comp.productId,
                                quantity = line.quantity * comp.qty,
                                unitPriceRupiah = 0L,
                                packageId = pkgId,
                                parentItemId = headerId,
                            ),
                        )
                    }
                    val pkgEntity = pkgById[pkgId]
                    promosWire.add(
                        TxPromoWireInput(
                            id = UUID.randomUUID().toString(),
                            promoId = null,
                            packageId = pkgId,
                            type = "PACKAGE",
                            code = null,
                            name = pkgEntity?.name ?: line.productName,
                            ruleSnapshotJson = "{}",
                            discountRupiah = 0L,
                            applications = line.quantity,
                        ),
                    )
                    localItems.add(
                        LocalTransactionItemEntity(
                            id = headerId,
                            transactionId = transactionId,
                            productId = null,
                            productName = line.productName,
                            quantity = line.quantity,
                            unitPriceRupiah = line.unitPriceRupiah,
                            packageId = pkgId,
                        ),
                    )
                } else {
                    val itemId = UUID.randomUUID().toString()
                    wireItems.add(
                        TxItemWireInput(
                            id = itemId,
                            productId = line.productId,
                            quantity = line.quantity,
                            unitPriceRupiah = line.unitPriceRupiah,
                        ),
                    )
                    localItems.add(
                        LocalTransactionItemEntity(
                            id = itemId,
                            transactionId = transactionId,
                            productId = line.productId,
                            productName = line.productName,
                            quantity = line.quantity,
                            unitPriceRupiah = line.unitPriceRupiah,
                        ),
                    )
                }
            }

            val appliedCode = current.promoEvaluation.appliedCode
            val customerName =
                current.activeMenuQrOrder?.let { "${it.customerName} (${it.tableLabel})" }
                    ?: current.attachedMember?.name
                    ?: "Umum"
            val payloadJson =
                buildTransactionPayloadV2Json(
                    transactionId = transactionId,
                    shiftId = shiftId,
                    deviceId = deviceId,
                    shortCode = shortCode,
                    customerName = customerName,
                    tenders = tenderInputs,
                    items = wireItems,
                    promos = promosWire,
                    promoCode = appliedCode,
                    subtotalRupiah = current.subtotalRupiah,
                    discountRupiah = current.discountRupiah,
                    totalRupiah = totalRupiah,
                    masterDataVersion = masterVersion,
                    nowMs = nowMs,
                )

            val promosJsonStr =
                JSONArray().apply {
                    for (pw in promosWire) {
                        put(
                            JSONObject().apply {
                                put("name", pw.name)
                                put("type", pw.type)
                                put("discount_amount", pw.discountRupiah)
                            },
                        )
                    }
                }.toString()

            val cashReceivedRupiah =
                tenders
                    .filter { it.method == "CASH" }
                    .sumOf { it.cashGivenRupiah }

            withContext(Dispatchers.IO) {
                localTransactionDao?.saveTransactionWithItems(
                    tx =
                        LocalTransactionEntity(
                            id = transactionId,
                            shiftId = shiftId,
                            staffId = shift.staffId,
                            staffName = shift.staffName,
                            shortCode = shortCode,
                            customerName = customerName,
                            subtotalRupiah = current.subtotalRupiah,
                            discountRupiah = current.discountRupiah,
                            totalRupiah = totalRupiah,
                            promoCode = appliedCode,
                            paymentMethod = summaryMethod,
                            cashReceivedRupiah = cashReceivedRupiah,
                            paymentsJson = JSONArray().apply {
                                for (t in tenderInputs) {
                                    put(
                                        JSONObject().apply {
                                            put("method", t.method)
                                            put("amount", t.amountRupiah)
                                            if (t.traceNumber != null) put("trace_number", t.traceNumber)
                                            if (t.cardLast4 != null) put("card_last4", t.cardLast4)
                                        },
                                    )
                                }
                            }.toString(),
                            promosJson = promosJsonStr,
                            status = "COMPLETED",
                            masterDataVersion = masterVersion,
                            clientCreatedAtMs = nowMs,
                        ),
                    items = localItems,
                )
            }

            // 1. Enqueue to encrypted Outbox queue (stacks safely when offline)
            OutboxSyncWorker.enqueueAndSchedule(
                context = context,
                entityType = OutboxEntityType.TRANSACTION,
                entityId = transactionId,
                payloadJson = payloadJson,
                masterDataVersion = masterVersion,
            )

            // 2. Clear cart & discounts
            cartStore?.clearActiveCart()
            val completedQrOrder = current.activeMenuQrOrder
            _uiState.update {
                it.copy(
                    isProcessingPayment = false,
                    isPaymentSheetOpen = false,
                    activeMenuQrOrder = null,
                    pendingTransactionId = null,
                    pendingShortCode = "",
                    enteredPromoCode = "",
                    appliedPromoCode = null,
                    promoEvaluation = PromoEvaluationResult(),
                    discountPercent = 0,
                    discountNominalRupiah = 0L,
                )
            }
            if (completedQrOrder != null) {
                val term = current.terminal
                if (term != null) {
                    viewModelScope.launch {
                        PosMenuOrdersApi.acknowledge(
                            baseUrl = BuildConfig.API_BASE_URL,
                            deviceToken = term.deviceToken,
                            orderId = completedQrOrder.id,
                            action = "COMPLETE",
                            staffId = shift.staffId,
                            shiftId = shiftId,
                            deviceId = deviceId,
                        )
                        fetchMenuQrOrdersQuietly()
                    }
                }
            }

            val changeRupiah =
                tenders
                    .filter { it.method == "CASH" }
                    .sumOf { (it.cashGivenRupiah - it.amountRupiah).coerceAtLeast(0L) }
            val changeNotice = if (changeRupiah > 0L) " (Kembalian: Rp ${formatRupiahNumber(changeRupiah)})" else ""
            emitMessage("Transaksi $shortCode selesai!$changeNotice")

            if (current.printerProfiles.any { it.isEnabled && it.address.isNotBlank() }) {
                val receiptLines =
                    localItems.map { item ->
                        ReceiptLineData(
                            productName = item.productName,
                            quantity = item.quantity,
                            unitPriceRupiah = item.unitPriceRupiah,
                            discountRupiah = item.discountRupiah,
                        )
                    }
                val isCash = tenders.any { it.method == "CASH" }
                val promoNotes =
                    current.promoEvaluation.appliedPromos.map { promo ->
                        "${promo.name} (-Rp ${formatRupiahNumber(promo.discountRupiah)})"
                    }
                var proLogoBitmap: Bitmap? = null
                var watermarkBitmap: Bitmap? = null
                try {
                    proLogoBitmap = withContext(Dispatchers.IO) { ReceiptLogoCache.decodeCachedLogoBitmap(context) }
                    watermarkBitmap = withContext(Dispatchers.IO) { decodeWatermarkBitmap(context) }
                    val report =
                        ThermalPrinterManager.printToAllEnabled(context, current.printerProfiles) { profile ->
                            if (profile.role == PrinterRole.KITCHEN) {
                                EscPosReceiptBuilder.buildKitchenTicketBytes(
                                    shortCode = shortCode,
                                    outletName = current.outletName,
                                    cashierName = shift.staffName,
                                    customerName = customerName,
                                    issuedAtMs = nowMs,
                                    lines = receiptLines,
                                    paperWidthMm = profile.paperWidthMm,
                                    fontDensity = profile.fontDensity,
                                    copies = profile.copies,
                                )
                            } else {
                                EscPosReceiptBuilder.buildTransactionReceiptBytes(
                                    data =
                                        ReceiptPrintData(
                                            transactionId = transactionId,
                                            shortCode = shortCode,
                                            businessName = current.businessName,
                                            outletName = current.outletName,
                                            cashierName = shift.staffName,
                                            customerName = customerName,
                                            issuedAtMs = nowMs,
                                            lines = receiptLines,
                                            subtotalRupiah = current.subtotalRupiah,
                                            discountRupiah = current.discountRupiah,
                                            totalRupiah = totalRupiah,
                                            paymentSummary = summaryMethod,
                                            cashReceivedRupiah = cashReceivedRupiah,
                                            changeRupiah = changeRupiah,
                                            openCashDrawer = isCash && profile.isPrimary,
                                            promoNotes = promoNotes,
                                        ),
                                    paperWidthMm = profile.paperWidthMm,
                                    fontDensity = profile.fontDensity,
                                    copies = profile.copies,
                                    receiptConfig = current.receiptConfig,
                                    outletAddress = current.outletAddress,
                                    proLogoBitmap = proLogoBitmap,
                                    watermarkBitmap = watermarkBitmap,
                                )
                            }
                        }
                    if (report.anySuccess) {
                        withContext(Dispatchers.IO) {
                            localTransactionDao?.recordReceiptPrinted(transactionId, System.currentTimeMillis())
                        }
                    }
                    if (report.failures.isNotEmpty()) {
                        emitMessage("Transaksi tersimpan, printer gagal: ${report.summaryErrorMessage}", isError = true)
                    }
                } finally {
                    proLogoBitmap?.recycle()
                    watermarkBitmap?.recycle()
                }
            }

            // FIFO Pending Recall: after checkout completes, auto-recall oldest held order > TTL minutes (locked qty)
            val ttlMs = current.heldOrderTtlMinutes * 60_000L
            val expiredOldest =
                current.heldOrders
                    .sortedBy { it.draft.createdAtEpochMs }
                    .firstOrNull { nowMs - it.draft.createdAtEpochMs >= ttlMs }
            if (expiredOldest != null) {
                val recalled = cartStore?.resumeHeldOrder(expiredOldest.draft.draftId, lockRecall = true) == true
                if (recalled) {
                    SecurityEventLogger.log(
                        context = context,
                        eventType = PosSecurityEventType.PENDING_EXPIRED_RECALL,
                        severity = "INFO",
                        shiftId = shiftId,
                        staffId = shift.staffId,
                        details =
                            mapOf(
                                "held_draft_id" to expiredOldest.draft.draftId,
                                "hold_label" to expiredOldest.draft.holdLabel,
                                "ttl_minutes" to current.heldOrderTtlMinutes,
                            ),
                        masterDataVersion = masterVersion,
                    )
                    emitMessage(
                        "Pending \"${expiredOldest.draft.holdLabel}\" lewat ${current.heldOrderTtlMinutes} mnt - otomatis dimuat (qty terkunci).",
                    )
                }
            }
            } finally {
                _uiState.update { it.copy(isProcessingPayment = false) }
            }
        }
    }

    fun onOpenSettingsSheet() = _uiState.update { it.copy(isSettingsSheetOpen = true) }

    fun onDismissSettingsSheet() = _uiState.update { it.copy(isSettingsSheetOpen = false) }

    fun onSavePrinterConfig(config: SavedPrinterConfig) {
        val context = appContext ?: return
        _uiState.update { it.copy(printerConfig = config) }
        viewModelScope.launch {
            TerminalStorage(context).savePrinterConfig(config)
        }
    }

    fun onSavePrinterProfiles(profiles: List<SavedPrinterProfile>) {
        val context = appContext ?: return
        val firstPrimaryIdx =
            profiles.indexOfFirst { it.isEnabled && it.isPrimary }.takeIf { it >= 0 }
                ?: profiles.indexOfFirst { it.isEnabled }
        val normalized = profiles.mapIndexed { idx, p -> p.copy(isPrimary = idx == firstPrimaryIdx) }
        viewModelScope.launch {
            val cfg =
                withContext(Dispatchers.IO) {
                    val storage = TerminalStorage(context)
                    storage.savePrinterProfiles(normalized)
                    storage.getPrinterConfig()
                }
            _uiState.update { it.copy(printerProfiles = normalized, printerConfig = cfg) }
            emitMessage("Pengaturan printer (${normalized.count { it.isEnabled }} aktif) berhasil disimpan.")
        }
    }

    fun onTestPrint(config: SavedPrinterConfig) {
        val context = appContext ?: return
        if (_uiState.value.isPrintingReceipt) return
        _uiState.update { it.copy(isPrintingReceipt = true) }
        viewModelScope.launch {
            var watermarkBitmap: Bitmap? = null
            try {
                watermarkBitmap = withContext(Dispatchers.IO) { decodeWatermarkBitmap(context) }
                val bytes =
                    EscPosReceiptBuilder.buildTestPrintBytes(
                        outletName = _uiState.value.outletName,
                        deviceId = _uiState.value.deviceId,
                        paperWidthMm = config.paperWidthMm,
                        watermarkBitmap = watermarkBitmap,
                    )
                val result = BluetoothThermalPrinter.printBytes(context, config.macAddress, bytes)
                when (result) {
                    PrinterResult.Success -> emitMessage("Uji cetak berhasil dikirim ke ${config.name.ifBlank { config.macAddress }}.")
                    is PrinterResult.Failure -> emitMessage(result.message, isError = true)
                }
            } finally {
                _uiState.update { it.copy(isPrintingReceipt = false) }
                watermarkBitmap?.recycle()
            }
        }
    }

    fun onTestPrintProfile(profile: SavedPrinterProfile) {
        val context = appContext ?: return
        if (_uiState.value.isPrintingReceipt) return
        _uiState.update { it.copy(isPrintingReceipt = true) }
        viewModelScope.launch {
            var proLogoBitmap: Bitmap? = null
            var watermarkBitmap: Bitmap? = null
            try {
                val snap = _uiState.value
                proLogoBitmap = withContext(Dispatchers.IO) { ReceiptLogoCache.decodeCachedLogoBitmap(context) }
                watermarkBitmap = withContext(Dispatchers.IO) { decodeWatermarkBitmap(context) }
                val bytes =
                    EscPosReceiptBuilder.buildTestPrintBytes(
                        outletName = snap.outletName,
                        deviceId = snap.deviceId,
                        paperWidthMm = profile.paperWidthMm,
                        printerLabel = profile.name,
                        watermarkBitmap = watermarkBitmap,
                        receiptConfig = snap.receiptConfig,
                        outletAddress = snap.outletAddress,
                        proLogoBitmap = proLogoBitmap,
                    )
                val result = ThermalPrinterManager.printToSingle(context, profile, bytes)
                when (result) {
                    PrinterResult.Success -> emitMessage("Uji cetak berhasil dikirim ke ${profile.name.ifBlank { profile.address }}.")
                    is PrinterResult.Failure -> emitMessage(result.message, isError = true)
                }
            } finally {
                _uiState.update { it.copy(isPrintingReceipt = false) }
                proLogoBitmap?.recycle()
                watermarkBitmap?.recycle()
            }
        }
    }

    fun onTestPrintAllEnabled(profiles: List<SavedPrinterProfile>) {
        val context = appContext ?: return
        if (_uiState.value.isPrintingReceipt) return
        val enabledTargets = profiles.filter { it.isEnabled && it.address.isNotBlank() }
        if (enabledTargets.isEmpty()) {
            emitMessage("Aktifkan minimal 1 printer terlebih dahulu.", isError = true)
            return
        }
        _uiState.update { it.copy(isPrintingReceipt = true) }
        viewModelScope.launch {
            var proLogoBitmap: Bitmap? = null
            var watermarkBitmap: Bitmap? = null
            try {
                val snap = _uiState.value
                proLogoBitmap = withContext(Dispatchers.IO) { ReceiptLogoCache.decodeCachedLogoBitmap(context) }
                watermarkBitmap = withContext(Dispatchers.IO) { decodeWatermarkBitmap(context) }
                val report =
                    ThermalPrinterManager.printToAllEnabled(context, enabledTargets) { profile ->
                        EscPosReceiptBuilder.buildTestPrintBytes(
                            outletName = snap.outletName,
                            deviceId = snap.deviceId,
                            paperWidthMm = profile.paperWidthMm,
                            printerLabel = profile.name,
                            watermarkBitmap = watermarkBitmap,
                            receiptConfig = snap.receiptConfig,
                            outletAddress = snap.outletAddress,
                            proLogoBitmap = proLogoBitmap,
                        )
                    }
                if (report.failures.isEmpty()) {
                    emitMessage("Uji cetak selesai: ${report.successCount}/${report.results.size} printer berhasil.")
                } else {
                    emitMessage(
                        "Uji cetak ${report.successCount}/${report.results.size} berhasil. Gagal: ${report.summaryErrorMessage}",
                        isError = true,
                    )
                }
            } finally {
                _uiState.update { it.copy(isPrintingReceipt = false) }
                proLogoBitmap?.recycle()
                watermarkBitmap?.recycle()
            }
        }
    }

    fun onKickCashDrawer(profile: SavedPrinterProfile) {
        val context = appContext ?: return
        viewModelScope.launch {
            when (val res = ThermalPrinterManager.kickCashDrawer(context, profile)) {
                PrinterResult.Success -> emitMessage("Pulsa laci kasir dikirim ke ${profile.name.ifBlank { profile.address }}.")
                is PrinterResult.Failure -> emitMessage(res.message, isError = true)
            }
        }
    }

    fun onManualSync() {
        val context = appContext ?: return
        val terminal = _uiState.value.terminal ?: return
        if (_uiState.value.isSyncingManual) return
        _uiState.update { it.copy(isSyncingManual = true) }
        viewModelScope.launch {
            OutboxSyncWorker.flushPendingNow(context)
            val result = fetchMasterData(BuildConfig.API_BASE_URL, terminal.deviceToken)
            when (result) {
                is MasterDataSyncResult.Success -> {
                    val storage = TerminalStorage(context)
                    storage.saveMasterData(result.snapshot)
                    val dao = catalogDao
                    if (dao != null) reloadPromoCacheFromRoom(dao)
                    val catList = withContext(Dispatchers.IO) { dao?.getProductsPage(null, 80, 0).orEmpty() }
                    val meta = withContext(Dispatchers.IO) { dao?.getSyncMeta() }
                    val refreshedAddress = withContext(Dispatchers.IO) { storage.getOutletAddress() }
                    val refreshedReceiptConfig = withContext(Dispatchers.IO) { storage.getReceiptConfig() }
                    val refreshedPaymentConfig = withContext(Dispatchers.IO) { storage.getPaymentConfig() }
                    _uiState.update {
                        val eval = evaluatePromosFor(it.cart, it.appliedPromoCode)
                        it.copy(
                            isSyncingManual = false,
                            businessName = meta?.businessName?.ifBlank { it.businessName } ?: it.businessName,
                            outletName = meta?.outletName?.ifBlank { it.outletName } ?: it.outletName,
                            outletAddress = refreshedAddress,
                            receiptConfig = refreshedReceiptConfig,
                            paymentConfig = refreshedPaymentConfig,
                            catalogProducts = catList,
                            promoPackages = cachedPackages,
                            promoEvaluation = eval,
                            masterDataVersion = meta?.version ?: result.snapshot.version,
                            blindCloseEnabled = meta?.blindCloseEnabled ?: it.blindCloseEnabled,
                            voidThresholdQty = meta?.voidThresholdQty ?: it.voidThresholdQty,
                            maxQtyDecreaseBeforeVoid = meta?.maxQtyDecreaseBeforeVoid ?: it.maxQtyDecreaseBeforeVoid,
                            heldOrderMaxCount = meta?.heldOrderMaxCount ?: it.heldOrderMaxCount,
                            heldOrderTtlMinutes = meta?.heldOrderTtlMinutes ?: it.heldOrderTtlMinutes,
                            allowReviewQueueFallback = meta?.allowReviewQueueFallback ?: it.allowReviewQueueFallback,
                            requireSupervisorForVoid = meta?.requireSupervisorForVoid ?: it.requireSupervisorForVoid,
                            requireSupervisorForReturn = meta?.requireSupervisorForReturn ?: it.requireSupervisorForReturn,
                            kioskExitPermission = meta?.kioskExitPermission ?: it.kioskExitPermission,
                            kioskExitPinHash = meta?.kioskExitPinHash ?: it.kioskExitPinHash,
                            historyScope = meta?.historyScope ?: it.historyScope,
                        )
                    }
                    syncReceiptLogo(context, refreshedReceiptConfig, storage)
                    emitMessage("Sinkronisasi master data v${result.snapshot.version} selesai.")
                }
                is MasterDataSyncResult.Rejected -> {
                    _uiState.update { it.copy(isSyncingManual = false) }
                    emitMessage(result.serverMessage ?: "Gagal sinkron master data.", isError = true)
                }
                MasterDataSyncResult.Unreachable -> {
                    _uiState.update { it.copy(isSyncingManual = false) }
                    emitMessage("Server tidak terjangkau. Antrean Outbox tetap tersimpan.", isError = true)
                }
            }
        }
    }

    fun onAttemptKioskExit(pin: String) {
        val context = appContext ?: return
        val current = _uiState.value
        val shift = current.activeShift
        viewModelScope.launch {
            var authorizedStaffId: String? = null
            var authorized = false

            if (current.kioskExitPinHash.isNotBlank() && verifyStaffPin(pin, current.kioskExitPinHash)) {
                authorized = true
                authorizedStaffId = shift?.staffId
            }

            if (!authorized) {
                val eligibleStaffs =
                    withContext(Dispatchers.IO) {
                        catalogDao
                            ?.getAllStaffs()
                            .orEmpty()
                            .filter { staff ->
                                staff.permissionsCsv
                                    .split(',')
                                    .any { p -> p.trim().equals(current.kioskExitPermission, ignoreCase = true) }
                            }
                    }
                for (staff in eligibleStaffs) {
                    if (verifyStaffPin(pin, staff.pinHash)) {
                        authorized = true
                        authorizedStaffId = staff.id
                        break
                    }
                }
            }

            if (authorized) {
                SecurityEventLogger.log(
                    context = context,
                    eventType = PosSecurityEventType.KIOSK_EXIT_GRANTED,
                    severity = "INFO",
                    shiftId = shift?.shiftId,
                    staffId = authorizedStaffId,
                    masterDataVersion = current.masterDataVersion,
                )
                _uiState.update { it.copy(isSettingsSheetOpen = false) }
                _events.tryEmit(DashboardEvent.KioskExitGranted)
            } else {
                SecurityEventLogger.log(
                    context = context,
                    eventType = PosSecurityEventType.KIOSK_EXIT_DENIED,
                    severity = "WARN",
                    shiftId = shift?.shiftId,
                    staffId = shift?.staffId,
                    masterDataVersion = current.masterDataVersion,
                )
                emitMessage("PIN keluar mode kiosk salah atau tidak memiliki izin.", isError = true)
            }
        }
    }

    fun onOpenCloseShiftSheet() {
        val current = _uiState.value
        val term = current.terminal
        val shouldRefreshQr = current.isOnline && term != null
        _uiState.update {
            it.copy(
                isCloseShiftPreCheckOpen = true,
                closeShiftPreCheck = buildCloseShiftPreCheck(it, isRefreshingQr = shouldRefreshQr),
            )
        }
        if (current.isOnline && term != null) {
            val shiftId = current.activeShift?.shiftId?.takeIf { it.isNotBlank() }
            val devId = current.deviceId.ifBlank { cachedDeviceId }.takeIf { it.isNotBlank() }
            viewModelScope.launch {
                when (
                    val res =
                        PosMenuOrdersApi.fetchQueue(
                            baseUrl = BuildConfig.API_BASE_URL,
                            deviceToken = term.deviceToken,
                            shiftId = shiftId,
                            deviceId = devId,
                        )
                ) {
                    is MenuOrdersFetchResult.Success -> {
                        _uiState.update { state ->
                            val updated = state.copy(menuQrOrders = res.orders)
                            updated.copy(
                                closeShiftPreCheck = buildCloseShiftPreCheck(updated, isRefreshingQr = false, qrError = null),
                            )
                        }
                    }
                    is MenuOrdersFetchResult.Failure -> {
                        _uiState.update { state ->
                            state.copy(
                                closeShiftPreCheck =
                                    buildCloseShiftPreCheck(
                                        state,
                                        isRefreshingQr = false,
                                        qrError = "Gagal memeriksa antrean QR terbaru: ${res.message}",
                                    ),
                            )
                        }
                    }
                }
            }
        }
    }

    fun onDismissCloseShiftPreCheck() =
        _uiState.update { it.copy(isCloseShiftPreCheckOpen = false, closeShiftPreCheck = null) }

    fun onProceedFromPreCheckToCloseShift() {
        val current = _uiState.value
        val preCheck = buildCloseShiftPreCheck(current, isRefreshingQr = false)
        if (!preCheck.allClear) {
            _uiState.update { it.copy(closeShiftPreCheck = preCheck) }
            return
        }
        _uiState.update {
            it.copy(
                isCloseShiftPreCheckOpen = false,
                closeShiftPreCheck = null,
                isCloseShiftPageOpen = true,
                closeShiftModel = CloseShiftUiModel(),
            )
        }
    }

    fun onCloseShiftCashChange(digits: String) {
        _uiState.update {
            it.copy(
                closeShiftModel = it.closeShiftModel.copy(
                    cashDigits = digits.filter(Char::isDigit).take(12),
                    errorMessage = null,
                ),
            )
        }
    }

    fun onCloseShiftEdcChange(digits: String) {
        _uiState.update {
            it.copy(
                closeShiftModel = it.closeShiftModel.copy(
                    edcDigits = digits.filter(Char::isDigit).take(12),
                    errorMessage = null,
                ),
            )
        }
    }

    fun onCloseShiftQrisChange(digits: String) {
        _uiState.update {
            it.copy(
                closeShiftModel = it.closeShiftModel.copy(
                    qrisDigits = digits.filter(Char::isDigit).take(12),
                    errorMessage = null,
                ),
            )
        }
    }

    fun onBackFromCloseShiftPage() {
        val model = _uiState.value.closeShiftModel
        if (model.isSubmittedLocked || model.syncState == CloseShiftSyncState.SYNCING) return
        _uiState.update { it.copy(isCloseShiftPageOpen = false) }
    }

    fun onSubmitCloseShiftLocked() {
        val current = _uiState.value
        val shift = current.activeShift ?: return
        val context = appContext ?: return
        val model = current.closeShiftModel
        if (model.isSubmittedLocked || model.syncState == CloseShiftSyncState.SYNCING) return
        if (current.blindCloseEnabled && model.cashDigits.isEmpty()) {
            _uiState.update {
                it.copy(
                    closeShiftModel = it.closeShiftModel.copy(
                        errorMessage = "Masukkan nominal tunai fisik di laci sebelum menutup shift.",
                    ),
                )
            }
            return
        }

        val declaredCash = model.declaredCashRupiah
        val declaredEdc = model.declaredEdcRupiah
        val declaredQris = model.declaredQrisRupiah
        _uiState.update {
            it.copy(
                closeShiftModel = it.closeShiftModel.copy(
                    isSubmittedLocked = true,
                    syncState = CloseShiftSyncState.SYNCING,
                    errorMessage = null,
                ),
            )
        }

        viewModelScope.launch {
            val localExpected = computeLocalExpectedShiftBreakdown(shift)
            val transferNoteSuffix =
                if (localExpected.transferRupiah > 0L) {
                    " Transfer Bank tercatat terpisah: Rp ${formatRupiahNumber(localExpected.transferRupiah)}."
                } else {
                    ""
                }
            _uiState.update {
                it.copy(
                    closeShiftModel = it.closeShiftModel.copy(
                        expectedCashRupiah = localExpected.cashRupiah,
                        expectedEdcRupiah = localExpected.edcRupiah,
                        expectedQrisRupiah = localExpected.qrisRupiah,
                        expectedCashNote = "Estimasi lokal perangkat (termasuk modal awal).$transferNoteSuffix",
                    ),
                )
            }

            val nowMs = System.currentTimeMillis()
            val deviceId = resolveDeviceId(context)
            val flushOutcome =
                if (shift.shiftId.isNotBlank()) {
                    val payload =
                        buildShiftClosePayloadJson(
                            shiftId = shift.shiftId,
                            staffId = shift.staffId,
                            deviceId = deviceId,
                            openingBalanceRupiah = shift.openingCashRupiah,
                            openedAtMs = shift.openedAtEpochMs,
                            closedAtMs = nowMs,
                            declaredCashRupiah = declaredCash,
                            declaredEdcRupiah = declaredEdc,
                            declaredQrisRupiah = declaredQris,
                            blindClose = current.blindCloseEnabled,
                            closedByStaffId = shift.staffId,
                            masterDataVersion = current.masterDataVersion,
                        )
                    OutboxSyncWorker.enqueueAndSchedule(
                        context = context,
                        entityType = OutboxEntityType.SHIFT,
                        entityId = shift.shiftId,
                        payloadJson = payload,
                        masterDataVersion = current.masterDataVersion,
                    )
                } else {
                    FlushOutcome.RETRY
                }

            val term = current.terminal
            val online = isCurrentlyOnline(context)
            if (online && flushOutcome == FlushOutcome.SUCCESS && term != null && shift.shiftId.isNotBlank()) {
                when (val res = PosShiftApi.fetchShiftReconcileSummary(BuildConfig.API_BASE_URL, term.deviceToken, shift.shiftId)) {
                    is ShiftReconcileSummaryResult.Success -> {
                        val s = res.summary
                        val isClosedOnServer = s.reconciled || s.status.equals("CLOSED", ignoreCase = true)
                        val hasServerExpected =
                            s.expectedCashRupiah != null || s.expectedEdcRupiah != null || s.expectedQrisRupiah != null
                        _uiState.update {
                            val resolvedCashNote =
                                if (isClosedOnServer && hasServerExpected) {
                                    val base = s.expectedCashNote ?: "Rekonsiliasi resmi server (termasuk modal awal & retur)."
                                    if (transferNoteSuffix.isNotEmpty() && !base.contains("Transfer", ignoreCase = true)) {
                                        "$base$transferNoteSuffix"
                                    } else {
                                        base
                                    }
                                } else {
                                    s.expectedCashNote ?: it.closeShiftModel.expectedCashNote
                                }
                            it.copy(
                                closeShiftModel = it.closeShiftModel.copy(
                                    expectedCashRupiah = s.expectedCashRupiah ?: localExpected.cashRupiah,
                                    expectedEdcRupiah = s.expectedEdcRupiah ?: localExpected.edcRupiah,
                                    expectedQrisRupiah = s.expectedQrisRupiah ?: localExpected.qrisRupiah,
                                    expectedCashNote = resolvedCashNote,
                                    serverReconciledAt = s.reconciledAtIso?.let(::formatReconcileTimeLabel),
                                    syncState = if (isClosedOnServer) CloseShiftSyncState.SYNCED else CloseShiftSyncState.OFFLINE_QUEUED,
                                    errorMessage = null,
                                ),
                            )
                        }
                    }
                    is ShiftReconcileSummaryResult.Failure -> {
                        _uiState.update {
                            it.copy(
                                closeShiftModel = it.closeShiftModel.copy(
                                    syncState = CloseShiftSyncState.OFFLINE_QUEUED,
                                    errorMessage = res.message,
                                ),
                            )
                        }
                    }
                    ShiftReconcileSummaryResult.Unreachable -> {
                        _uiState.update {
                            it.copy(
                                closeShiftModel = it.closeShiftModel.copy(
                                    syncState = CloseShiftSyncState.OFFLINE_QUEUED,
                                ),
                            )
                        }
                    }
                }
            } else {
                val errMsg =
                    if (flushOutcome == FlushOutcome.PERMANENT_FAILURE) {
                        "Penutupan shift ditolak server. Periksa status antrean sinkronisasi."
                    } else {
                        null
                    }
                _uiState.update {
                    it.copy(
                        closeShiftModel = it.closeShiftModel.copy(
                            syncState = CloseShiftSyncState.OFFLINE_QUEUED,
                            errorMessage = errMsg,
                        ),
                    )
                }
            }
        }
    }

    fun onFinishCloseShiftToLogin() {
        val context = appContext ?: return
        if (_uiState.value.closeShiftModel.syncState == CloseShiftSyncState.SYNCING) return
        viewModelScope.launch {
            TerminalStorage(context).saveActiveShift(null)
            cartStore?.clearActiveCart()
            initializedShiftId = null
            _uiState.update {
                it.copy(
                    isCloseShiftPageOpen = false,
                    isCloseShiftPreCheckOpen = false,
                    closeShiftPreCheck = null,
                    closeShiftModel = CloseShiftUiModel(),
                    activeMenuQrOrder = null,
                    pendingTransactionId = null,
                    pendingShortCode = "",
                    isShiftOverThreeDays = false,
                    isThreeDayWarningDismissed = false,
                )
            }
            _events.tryEmit(DashboardEvent.ShiftClosed)
        }
    }

    // Antrean Order QR Meja (posgodinov-menu)

    fun onOpenMenuQrSheet() {
        _uiState.update { it.copy(isMenuQrSheetOpen = true) }
        refreshMenuQrOrders()
    }

    fun onDismissMenuQrSheet() {
        _uiState.update { it.copy(isMenuQrSheetOpen = false) }
    }

    fun refreshMenuQrOrders() {
        val current = _uiState.value
        val term = current.terminal ?: return
        val shiftId = current.activeShift?.shiftId?.takeIf { it.isNotBlank() }
        val devId = current.deviceId.ifBlank { cachedDeviceId }.takeIf { it.isNotBlank() }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingMenuQrOrders = true) }
            when (
                val res =
                    PosMenuOrdersApi.fetchQueue(
                        baseUrl = BuildConfig.API_BASE_URL,
                        deviceToken = term.deviceToken,
                        shiftId = shiftId,
                        deviceId = devId,
                    )
            ) {
                is MenuOrdersFetchResult.Success -> {
                    _uiState.update { it.copy(menuQrOrders = res.orders, isLoadingMenuQrOrders = false) }
                }
                is MenuOrdersFetchResult.Failure -> {
                    _uiState.update { it.copy(isLoadingMenuQrOrders = false) }
                    emitMessage(res.message, isError = true)
                }
            }
        }
    }

    private suspend fun fetchMenuQrOrdersQuietly() {
        val current = _uiState.value
        val term = current.terminal ?: return
        val shift = current.activeShift ?: return
        if (!current.isOnline) return
        val devId = current.deviceId.ifBlank { cachedDeviceId }.takeIf { it.isNotBlank() }
        when (
            val res =
                PosMenuOrdersApi.fetchQueue(
                    baseUrl = BuildConfig.API_BASE_URL,
                    deviceToken = term.deviceToken,
                    shiftId = shift.shiftId.takeIf { it.isNotBlank() },
                    deviceId = devId,
                )
        ) {
            is MenuOrdersFetchResult.Success -> {
                _uiState.update { it.copy(menuQrOrders = res.orders) }
            }
            is MenuOrdersFetchResult.Failure -> Unit
        }
    }

    fun onAcceptQrisMenuOrder(order: MenuOrderDto) {
        if (order.paymentMethod == "QRIS" && !order.paymentStatus.equals("PAID", ignoreCase = true)) {
            emitMessage("Pembayaran QRIS pesanan ${order.orderCode} belum lunas.", isError = true)
            return
        }
        acknowledgeMenuQrOrder(order, "ACCEPT")
    }

    fun onCancelMenuQrOrder(order: MenuOrderDto) = acknowledgeMenuQrOrder(order, "CANCEL")

    fun onCompleteQrisMenuOrder(order: MenuOrderDto) {
        if (order.paymentMethod == "QRIS" && !order.paymentStatus.equals("PAID", ignoreCase = true)) {
            emitMessage("Pembayaran QRIS pesanan ${order.orderCode} belum lunas.", isError = true)
            return
        }
        val current = _uiState.value
        val term = current.terminal ?: return
        if (!inFlightMenuOrderIds.add(order.id)) return
        val shift = current.activeShift
        val context = appContext
        val shiftId = shift?.shiftId?.takeIf { it.isNotBlank() }
        val devId = current.deviceId.ifBlank { cachedDeviceId }.takeIf { it.isNotBlank() }

        viewModelScope.launch {
            try {
                when (
                    val res =
                        PosMenuOrdersApi.acknowledge(
                            baseUrl = BuildConfig.API_BASE_URL,
                            deviceToken = term.deviceToken,
                            orderId = order.id,
                            action = "COMPLETE",
                            staffId = shift?.staffId.orEmpty(),
                            shiftId = shiftId,
                            deviceId = devId,
                        )
                ) {
                    is MenuOrderAckResult.Success -> {
                        emitMessage("Order ${order.orderCode} (${order.tableLabel}) selesai diproses")
                        fetchMenuQrOrdersQuietly()
                        if (context != null && current.printerProfiles.any { it.isEnabled && it.address.isNotBlank() }) {
                            val qrLines =
                                order.items.map { item ->
                                    ReceiptLineData(
                                        productName = item.itemName,
                                        quantity = item.quantity,
                                        unitPriceRupiah = item.unitPriceRupiah,
                                        discountRupiah = 0L,
                                    )
                                }
                            var proLogoBitmap: Bitmap? = null
                            var watermarkBitmap: Bitmap? = null
                            try {
                                proLogoBitmap = withContext(Dispatchers.IO) { ReceiptLogoCache.decodeCachedLogoBitmap(context) }
                                watermarkBitmap = withContext(Dispatchers.IO) { decodeWatermarkBitmap(context) }
                                ThermalPrinterManager.printToAllEnabled(context, current.printerProfiles) { profile ->
                                    if (profile.role == PrinterRole.KITCHEN) {
                                        EscPosReceiptBuilder.buildKitchenTicketBytes(
                                            shortCode = order.orderCode,
                                            outletName = current.outletName,
                                            cashierName = shift?.staffName ?: "Self-Order",
                                            customerName = "${order.customerName} (${order.tableLabel})",
                                            issuedAtMs = System.currentTimeMillis(),
                                            lines = qrLines,
                                            paperWidthMm = profile.paperWidthMm,
                                            fontDensity = profile.fontDensity,
                                            copies = profile.copies,
                                        )
                                    } else {
                                        EscPosReceiptBuilder.buildTransactionReceiptBytes(
                                            data =
                                                ReceiptPrintData(
                                                    transactionId = order.id,
                                                    shortCode = order.orderCode,
                                                    businessName = current.businessName,
                                                    outletName = current.outletName,
                                                    cashierName = shift?.staffName ?: "Self-Order",
                                                    customerName = "${order.customerName} (${order.tableLabel})",
                                                    issuedAtMs = System.currentTimeMillis(),
                                                    lines = qrLines,
                                                    subtotalRupiah = order.subtotalRupiah,
                                                    discountRupiah = order.discountRupiah,
                                                    totalRupiah = order.totalRupiah,
                                                    paymentSummary = "QRIS Self-Order",
                                                    cashReceivedRupiah = order.totalRupiah,
                                                    changeRupiah = 0L,
                                                    openCashDrawer = false,
                                                ),
                                            paperWidthMm = profile.paperWidthMm,
                                            fontDensity = profile.fontDensity,
                                            copies = profile.copies,
                                            receiptConfig = current.receiptConfig,
                                            outletAddress = current.outletAddress,
                                            proLogoBitmap = proLogoBitmap,
                                            watermarkBitmap = watermarkBitmap,
                                        )
                                    }
                                }
                            } finally {
                                proLogoBitmap?.recycle()
                                watermarkBitmap?.recycle()
                            }
                        }
                    }
                    is MenuOrderAckResult.Failure -> emitMessage(res.message, isError = true)
                }
            } finally {
                inFlightMenuOrderIds.remove(order.id)
            }
        }
    }

    fun onLoadPayAtCounterMenuOrder(order: MenuOrderDto) {
        if (isLockingQrOrder) return
        val lines =
            order.items.mapNotNull { item ->
                val pkgId = item.packageId
                val prodId = item.productId
                when {
                    pkgId != null ->
                        CartLineItem(
                            productId = "pkg:$pkgId",
                            productName = "[Paket] ${item.itemName}",
                            sku = null,
                            unitPriceRupiah = item.unitPriceRupiah,
                            quantity = item.quantity,
                            note = item.notes,
                            packageId = pkgId,
                        )
                    prodId != null ->
                        CartLineItem(
                            productId = prodId,
                            productName = item.itemName,
                            sku = cachedProductsById[prodId]?.sku,
                            unitPriceRupiah = item.unitPriceRupiah,
                            quantity = item.quantity,
                            note = item.notes,
                        )
                    else -> null
                }
            }
        if (lines.isEmpty()) {
            emitMessage("Item pesanan QR tidak dapat dimuat ke kasir", isError = true)
            return
        }
        val current = _uiState.value
        val term = current.terminal ?: return
        val shift = current.activeShift ?: return
        val context = appContext

        isLockingQrOrder = true
        _uiState.update { it.copy(isLoadingMenuQrOrders = true) }
        viewModelScope.launch {
            try {
                val devId = if (context != null) resolveDeviceId(context) else current.deviceId
                val shiftId = shift.shiftId.takeIf { it.isNotBlank() }
                when (
                    val res =
                        PosMenuOrdersApi.acknowledge(
                            baseUrl = BuildConfig.API_BASE_URL,
                            deviceToken = term.deviceToken,
                            orderId = order.id,
                            action = "ACCEPT",
                            staffId = shift.staffId,
                            shiftId = shiftId,
                            deviceId = devId.takeIf { it.isNotBlank() },
                        )
                ) {
                    is MenuOrderAckResult.Success -> {
                        val txId = UUID.randomUUID().toString()
                        val latestConfig = _uiState.value.receiptConfig
                        val shortCode = generateReceiptShortCode(txId, System.currentTimeMillis(), latestConfig.prefix)
                        cartStore?.loadMenuQrOrder(lines, label = "${order.orderCode} - ${order.customerName}")
                        _uiState.update {
                            it.copy(
                                registerMode = RegisterMode.NORMAL,
                                activeMenuQrOrder = res.order,
                                enteredPromoCode = order.promoCode.orEmpty(),
                                appliedPromoCode = order.promoCode,
                                isMenuQrSheetOpen = false,
                                isPaymentSheetOpen = true,
                                pendingTransactionId = txId,
                                pendingShortCode = shortCode,
                            )
                        }
                    }
                    is MenuOrderAckResult.Failure -> {
                        emitMessage(res.message, isError = true)
                        fetchMenuQrOrdersQuietly()
                    }
                }
            } finally {
                isLockingQrOrder = false
                _uiState.update { it.copy(isLoadingMenuQrOrders = false) }
            }
        }
    }

    private fun acknowledgeMenuQrOrder(order: MenuOrderDto, action: String) {
        val current = _uiState.value
        val term = current.terminal ?: return
        if (!inFlightMenuOrderIds.add(order.id)) return
        val staffId = current.activeShift?.staffId.orEmpty()
        val shiftId = current.activeShift?.shiftId?.takeIf { it.isNotBlank() }
        val devId = current.deviceId.ifBlank { cachedDeviceId }.takeIf { it.isNotBlank() }
        viewModelScope.launch {
            try {
                when (
                    val res =
                        PosMenuOrdersApi.acknowledge(
                            baseUrl = BuildConfig.API_BASE_URL,
                            deviceToken = term.deviceToken,
                            orderId = order.id,
                            action = action,
                            staffId = staffId,
                            shiftId = shiftId,
                            deviceId = devId,
                        )
                ) {
                    is MenuOrderAckResult.Success -> {
                        emitMessage("Status ${order.orderCode} diperbarui")
                        fetchMenuQrOrdersQuietly()
                    }
                    is MenuOrderAckResult.Failure -> emitMessage(res.message, isError = true)
                }
            } finally {
                inFlightMenuOrderIds.remove(order.id)
            }
        }
    }

    private fun decodeWatermarkBitmap(context: Context): Bitmap? =
        try {
            BitmapFactory.decodeResource(context.resources, R.drawable.godinov_pos_logo)
        } catch (_: IllegalArgumentException) {
            null
        }

    private fun buildCloseShiftPreCheck(
        state: DashboardUiState,
        isRefreshingQr: Boolean = false,
        qrError: String? = null,
    ): CloseShiftPreCheckState {
        val specialLabel =
            when (state.registerMode) {
                RegisterMode.WASTE -> "Mode Waste aktif"
                RegisterMode.RETURN -> "Mode Retur aktif"
                RegisterMode.NORMAL -> ""
            }
        val blockingLabel =
            when {
                state.isProcessingPayment || state.isPaymentSheetOpen -> "Proses pembayaran sedang terbuka"
                state.pendingVoidTarget != null -> "Dialog Void belum selesai"
                state.isWasteSheetOpen -> "Dialog Waste masih terbuka"
                state.pendingReturnTarget != null -> "Dialog Retur masih terbuka"
                state.pendingSupervisorAuth != null -> "Otorisasi PIN Supervisor masih terbuka"
                else -> ""
            }
        return CloseShiftPreCheckState(
            activeCartItemCount = state.cart.items.size,
            isSpecialModeActive = state.registerMode != RegisterMode.NORMAL,
            specialModeLabel = specialLabel,
            pendingOrdersCount = state.heldOrders.size,
            activeQrOrdersCount = state.menuQrOrders.size,
            hasOtherBlockingProcess = blockingLabel.isNotEmpty(),
            otherBlockingLabel = blockingLabel,
            isRefreshingQr = isRefreshingQr,
            qrRefreshError = qrError,
        )
    }

    private data class LocalShiftExpectedBreakdown(
        val cashRupiah: Long,
        val edcRupiah: Long,
        val qrisRupiah: Long,
        val transferRupiah: Long = 0L,
    )

    private suspend fun computeLocalExpectedShiftBreakdown(shift: ActiveShiftSession): LocalShiftExpectedBreakdown =
        withContext(Dispatchers.IO) {
            val txs =
                if (shift.shiftId.isBlank()) {
                    emptyList()
                } else {
                    localTransactionDao?.observeByShift(shift.shiftId)?.first().orEmpty()
                }
            var cashSales = 0L
            var edcSales = 0L
            var qrisSales = 0L
            var transferSales = 0L
            for (tx in txs) {
                if (tx.status == "VOIDED") continue
                var parsedAny = false
                if (tx.paymentsJson.isNotBlank()) {
                    try {
                        val arr = JSONArray(tx.paymentsJson)
                        for (i in 0 until arr.length()) {
                            val obj = arr.optJSONObject(i) ?: continue
                            val method = obj.optString("method").uppercase(Locale.US)
                            val amt = obj.optLong("amount", 0L).coerceAtLeast(0L)
                            when (method) {
                                "CASH" -> { cashSales += amt; parsedAny = true }
                                "DEBIT", "CREDIT", "EDC" -> { edcSales += amt; parsedAny = true }
                                "QRIS" -> { qrisSales += amt; parsedAny = true }
                                "TRANSFER" -> { transferSales += amt; parsedAny = true }
                            }
                        }
                    } catch (_: JSONException) {
                        parsedAny = false
                    }
                }
                if (!parsedAny) {
                    when (tx.paymentMethod.uppercase(Locale.US)) {
                        "CASH" -> cashSales += tx.totalRupiah.coerceAtLeast(0L)
                        "DEBIT", "CREDIT", "EDC" -> edcSales += tx.totalRupiah.coerceAtLeast(0L)
                        "QRIS" -> qrisSales += tx.totalRupiah.coerceAtLeast(0L)
                        "TRANSFER" -> transferSales += tx.totalRupiah.coerceAtLeast(0L)
                    }
                }
            }
            LocalShiftExpectedBreakdown(
                cashRupiah = (shift.openingCashRupiah + cashSales).coerceAtLeast(0L),
                edcRupiah = edcSales.coerceAtLeast(0L),
                qrisRupiah = qrisSales.coerceAtLeast(0L),
                transferRupiah = transferSales.coerceAtLeast(0L),
            )
        }

    private fun formatReconcileTimeLabel(iso: String): String {
        val clean = iso.trim()
        if (clean.isEmpty()) return ""
        return try {
            val parser =
                SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("UTC")
                }
            val date = parser.parse(clean.take(19)) ?: return clean
            val out =
                SimpleDateFormat("HH:mm", Locale.forLanguageTag("id-ID")).apply {
                    timeZone = TimeZone.getTimeZone("Asia/Jakarta")
                }
            "${out.format(date)} WIB"
        } catch (_: ParseException) {
            clean
        }
    }

    private fun emitMessage(message: String, isError: Boolean = false) {
        _events.tryEmit(DashboardEvent.ShowMessage(message, isError))
    }

    companion object {
        const val SEARCH_DEBOUNCE_MS = 1700L
        private const val THREE_DAYS_MS = 72L * 3600L * 1000L
    }
}
