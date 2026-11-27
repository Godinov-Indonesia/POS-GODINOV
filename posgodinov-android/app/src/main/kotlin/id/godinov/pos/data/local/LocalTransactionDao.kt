package id.godinov.pos.data.local

import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Entity(
    tableName = "local_transactions",
    indices = [
        Index(value = ["shift_id", "client_created_at_ms"]),
        Index(value = ["short_code"]),
    ],
)
data class LocalTransactionEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: String,
    @ColumnInfo(name = "shift_id")
    val shiftId: String,
    @ColumnInfo(name = "staff_id")
    val staffId: String,
    @ColumnInfo(name = "staff_name")
    val staffName: String,
    @ColumnInfo(name = "short_code")
    val shortCode: String,
    @ColumnInfo(name = "customer_name")
    val customerName: String,
    @ColumnInfo(name = "subtotal_rupiah")
    val subtotalRupiah: Long,
    @ColumnInfo(name = "discount_rupiah")
    val discountRupiah: Long,
    @ColumnInfo(name = "total_rupiah")
    val totalRupiah: Long,
    @ColumnInfo(name = "promo_code")
    val promoCode: String?,
    @ColumnInfo(name = "payment_method")
    val paymentMethod: String,
    @ColumnInfo(name = "cash_received_rupiah")
    val cashReceivedRupiah: Long,
    @ColumnInfo(name = "payments_json")
    val paymentsJson: String,
    @ColumnInfo(name = "promos_json")
    val promosJson: String,
    @ColumnInfo(name = "status")
    val status: String,
    @ColumnInfo(name = "receipt_printed_at_ms")
    val receiptPrintedAtMs: Long? = null,
    @ColumnInfo(name = "reprint_count")
    val reprintCount: Int = 0,
    @ColumnInfo(name = "return_state")
    val returnState: String = "NONE",
    @ColumnInfo(name = "master_data_version")
    val masterDataVersion: Long,
    @ColumnInfo(name = "client_created_at_ms")
    val clientCreatedAtMs: Long,
)

@Entity(
    tableName = "local_transaction_items",
    indices = [Index(value = ["transaction_id"])],
)
data class LocalTransactionItemEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: String,
    @ColumnInfo(name = "transaction_id")
    val transactionId: String,
    @ColumnInfo(name = "product_id")
    val productId: String?,
    @ColumnInfo(name = "product_name")
    val productName: String,
    @ColumnInfo(name = "quantity")
    val quantity: Int,
    @ColumnInfo(name = "unit_price_rupiah")
    val unitPriceRupiah: Long,
    @ColumnInfo(name = "discount_rupiah")
    val discountRupiah: Long = 0L,
    @ColumnInfo(name = "promo_id")
    val promoId: String? = null,
    @ColumnInfo(name = "package_id")
    val packageId: String? = null,
    @ColumnInfo(name = "parent_item_id")
    val parentItemId: String? = null,
    @ColumnInfo(name = "returned_quantity")
    val returnedQuantity: Int = 0,
)

@Dao
interface LocalTransactionDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTransaction(tx: LocalTransactionEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertItems(items: List<LocalTransactionItemEntity>)

    @Transaction
    suspend fun saveTransactionWithItems(
        tx: LocalTransactionEntity,
        items: List<LocalTransactionItemEntity>,
    ) {
        insertTransaction(tx)
        if (items.isNotEmpty()) insertItems(items)
    }

    @Query("SELECT * FROM local_transactions WHERE shift_id = :shiftId ORDER BY client_created_at_ms DESC")
    fun observeByShift(shiftId: String): Flow<List<LocalTransactionEntity>>

    @Query("SELECT * FROM local_transactions ORDER BY client_created_at_ms DESC LIMIT :limit")
    suspend fun getRecent(limit: Int = 50): List<LocalTransactionEntity>

    @Query("SELECT * FROM local_transactions WHERE id = :idOrCode OR UPPER(short_code) = UPPER(:idOrCode) LIMIT 1")
    suspend fun findByIdOrShortCode(idOrCode: String): LocalTransactionEntity?

    @Query("SELECT * FROM local_transaction_items WHERE transaction_id = :txId")
    suspend fun getItemsForTransaction(txId: String): List<LocalTransactionItemEntity>

    @Query(
        """
        UPDATE local_transactions
        SET receipt_printed_at_ms = COALESCE(receipt_printed_at_ms, :printedAtMs),
            reprint_count = CASE WHEN receipt_printed_at_ms IS NOT NULL THEN reprint_count + 1 ELSE reprint_count END
        WHERE id = :txId
        """,
    )
    suspend fun recordReceiptPrinted(
        txId: String,
        printedAtMs: Long,
    )

    @Query("UPDATE local_transactions SET status = 'VOIDED' WHERE id = :txId")
    suspend fun markVoided(txId: String)

    @Query("UPDATE local_transaction_items SET returned_quantity = returned_quantity + :qty WHERE id = :itemId")
    suspend fun addReturnedQuantity(
        itemId: String,
        qty: Int,
    )

    @Query("UPDATE local_transactions SET return_state = :returnState WHERE id = :txId")
    suspend fun updateReturnState(
        txId: String,
        returnState: String,
    )
}
