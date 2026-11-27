'use client'

import { Plus, Trash2 } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, NumericInput, Select } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { toastApiError } from '@/components/ui/toaster'
import { useCategories } from '@/features/admin/categories/hooks/useCategories'
import { useActiveOutletId, useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { useProducts } from '@/features/admin/products/hooks/useProducts'
import {
  PromoScheduleFields,
  type PromoScheduleState,
} from '@/features/admin/promos/components/PromoScheduleFields'
import { useCreatePromo, useUpdatePromo } from '@/features/admin/promos/hooks/usePromos'
import {
  PROMO_TYPE_LABELS,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from '@/features/admin/promos/lib/promo-helpers'
import { toMajor, toMinor } from '@/lib/money'
import { useSubTour } from '@/features/admin/tour/PageTourController'
import type {
  PromoDiscountType,
  PromoProductInputDto,
  PromoRewardType,
  PromoRole,
  PromoRuleBuyXGetYDto,
  PromoRuleCodeDto,
  PromoRuleDto,
  PromoRuleMinQtyDto,
  PromoRuleRewardOnlyDto,
  PromoType,
} from '@/lib/types/api'
import type { PromoView } from '@/lib/types/domain'

type TargetRow = {
  targetKind: 'PRODUCT' | 'CATEGORY'
  targetId: string
  role: PromoRole
  qty: number
}

export function PromoFormSheet({
  open,
  onClose,
  editing,
}: {
  open: boolean
  onClose: () => void
  editing: PromoView | null
}) {
  if (!open) return null
  return <PromoFormInner key={editing?.id ?? 'new'} open={open} onClose={onClose} editing={editing} />
}

function PromoFormInner({
  open,
  onClose,
  editing,
}: {
  open: boolean
  onClose: () => void
  editing: PromoView | null
}) {
  const { data: outlets = [] } = useOutlets()
  const activeOutletId = useActiveOutletId()
  const createPromo = useCreatePromo()
  const updatePromo = useUpdatePromo()

  useSubTour('promo-sheet', open)

  const initCodeRule = editing?.type === 'CODE' ? (editing.rule as PromoRuleCodeDto) : null
  const initMinQtyRule = editing?.type === 'MIN_QTY' ? (editing.rule as PromoRuleMinQtyDto) : null
  const initBuyXGetYRule =
    editing?.type === 'BUY_X_GET_Y' ? (editing.rule as PromoRuleBuyXGetYDto) : null
  const initRewardOnlyRule =
    editing &&
    editing.type !== 'CODE' &&
    editing.type !== 'MIN_QTY' &&
    editing.type !== 'BUY_X_GET_Y'
      ? (editing.rule as PromoRuleRewardOnlyDto)
      : null
  const initReward =
    initMinQtyRule?.reward ?? initBuyXGetYRule?.reward ?? initRewardOnlyRule?.reward ?? null

  const [name, setName] = React.useState(editing?.name ?? '')
  const [type, setType] = React.useState<PromoType>(editing?.type ?? 'CODE')
  const [code, setCode] = React.useState(editing?.code ?? '')
  const [priority, setPriority] = React.useState(String(editing?.priority ?? 0))
  const [maxApps, setMaxApps] = React.useState(
    editing?.max_applications != null ? String(editing.max_applications) : '',
  )
  const [quota, setQuota] = React.useState(editing?.quota != null ? String(editing.quota) : '')

  // CODE fields
  const [discountType, setDiscountType] = React.useState<PromoDiscountType>(
    initCodeRule?.discount_type ?? 'PERCENT',
  )
  const [codeValue, setCodeValue] = React.useState(
    initCodeRule
      ? String(initCodeRule.discount_type === 'AMOUNT' ? toMajor(initCodeRule.value) : initCodeRule.value)
      : '10',
  )
  const [maxDiscount, setMaxDiscount] = React.useState(
    initCodeRule?.max_discount != null ? String(toMajor(initCodeRule.max_discount)) : '',
  )
  const [minPurchase, setMinPurchase] = React.useState(
    initCodeRule?.min_purchase != null ? String(toMajor(initCodeRule.min_purchase)) : '',
  )
  const [excludePackages, setExcludePackages] = React.useState(
    initCodeRule?.exclude_packages ?? false,
  )
  const [excludeDiscounted, setExcludeDiscounted] = React.useState(
    initCodeRule?.exclude_discounted_items ?? false,
  )

  // Non-CODE fields
  const [rewardType, setRewardType] = React.useState<PromoRewardType>(initReward?.type ?? 'PERCENT')
  const [rewardValue, setRewardValue] = React.useState(
    initReward
      ? String(
          initReward.type === 'PERCENT' || initReward.type === 'FREE'
            ? initReward.value
            : toMajor(initReward.value),
        )
      : '10',
  )
  const [minQty, setMinQty] = React.useState(String(initMinQtyRule?.min_qty ?? 2))
  const [buyQty, setBuyQty] = React.useState(String(initBuyXGetYRule?.buy_qty ?? 2))
  const [getQty, setGetQty] = React.useState(String(initBuyXGetYRule?.get_qty ?? 1))
  const [targets, setTargets] = React.useState<TargetRow[]>(() =>
    (editing?.products ?? []).map((p) => ({
      targetKind: p.category_id ? 'CATEGORY' : 'PRODUCT',
      targetId: p.category_id ?? p.product_id ?? '',
      role: p.role,
      qty: p.qty,
    })),
  )

  const [schedule, setSchedule] = React.useState<PromoScheduleState>(() => ({
    allOutlets: editing?.all_outlets ?? true,
    outletIds: editing?.outlet_ids ?? [],
    startAt: toDatetimeLocalValue(editing?.start_at ?? new Date().toISOString()),
    endAt: toDatetimeLocalValue(editing?.end_at),
    activeDays: editing?.active_days ?? 127,
    startTime: editing?.start_time ?? '',
    endTime: editing?.end_time ?? '',
  }))

  const catalogOutletId =
    (!schedule.allOutlets && schedule.outletIds[0]) || activeOutletId || outlets[0]?.id || null
  const { data: products = [] } = useProducts(catalogOutletId)
  const { data: categories = [] } = useCategories(catalogOutletId)

  const addTargetRow = () => {
    const defaultKind = type === 'CATEGORY_DISCOUNT' ? 'CATEGORY' : 'PRODUCT'
    const defaultId =
      defaultKind === 'CATEGORY' ? (categories[0]?.id ?? '') : (products[0]?.id ?? '')
    setTargets((prev) => [
      ...prev,
      { targetKind: defaultKind, targetId: defaultId, role: 'TRIGGER', qty: 1 },
    ])
  }

  const buildRule = (): PromoRuleDto => {
    if (type === 'CODE') {
      const valNum = Number(codeValue) || 0
      return {
        discount_type: discountType,
        value: discountType === 'AMOUNT' ? toMinor(valNum) : valNum,
        max_discount: maxDiscount ? toMinor(Number(maxDiscount)) : null,
        min_purchase: minPurchase ? toMinor(Number(minPurchase)) : null,
        exclude_packages: excludePackages,
        exclude_discounted_items: excludeDiscounted,
      }
    }
    const rValNum = rewardType === 'FREE' ? 0 : Number(rewardValue) || 0
    const reward = {
      type: rewardType,
      value: rewardType === 'PERCENT' || rewardType === 'FREE' ? rValNum : toMinor(rValNum),
    }
    if (type === 'MIN_QTY') return { min_qty: Math.max(1, Number(minQty) || 1), reward }
    if (type === 'BUY_X_GET_Y') {
      return {
        buy_qty: Math.max(1, Number(buyQty) || 1),
        get_qty: Math.max(1, Number(getQty) || 1),
        reward,
      }
    }
    return { reward }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!schedule.allOutlets && schedule.outletIds.length === 0) {
      toast.error('Pilih minimal satu outlet atau centang Semua Outlet.')
      return
    }
    const productInputs: PromoProductInputDto[] = targets
      .filter((t) => t.targetId)
      .map((t) => ({
        product_id: t.targetKind === 'PRODUCT' ? t.targetId : null,
        category_id: t.targetKind === 'CATEGORY' ? t.targetId : null,
        role: t.role,
        qty: Math.max(1, t.qty),
      }))

    if (type !== 'CODE' && productInputs.length === 0) {
      toast.error('Tambahkan minimal satu produk atau kategori target promo.')
      return
    }

    const common = {
      name: name.trim(),
      code: type === 'CODE' ? code.trim().toUpperCase() : null,
      rule: buildRule(),
      priority: Number(priority) || 0,
      max_applications: maxApps ? Number(maxApps) : null,
      quota: quota ? Number(quota) : null,
      start_at: fromDatetimeLocalValue(schedule.startAt),
      end_at: schedule.endAt ? fromDatetimeLocalValue(schedule.endAt) : null,
      active_days: schedule.activeDays,
      start_time: schedule.startTime || null,
      end_time: schedule.endTime || null,
      outlet_ids: schedule.allOutlets ? [] : schedule.outletIds,
      products: productInputs,
    }

    try {
      if (editing) {
        await updatePromo.mutateAsync({ id: editing.id, type: editing.type, input: common })
        toast.success('Promo diperbarui.')
      } else {
        await createPromo.mutateAsync({ ...common, type })
        toast.success('Promo berhasil dibuat.')
      }
      onClose()
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan promo')
    }
  }

  const busy = createPromo.isPending || updatePromo.isPending

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Promo' : 'Buat Promo Baru'}
      className="lg:w-[42rem]"
      footer={
        <>
          <Button type="button" variant="neutral" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button type="submit" form="promo-form" variant="primary" disabled={busy}>
            {busy ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Buat Promo'}
          </Button>
        </>
      }
    >
      <form
        id="promo-form"
        data-tour="promo-sheet-body"
        onSubmit={handleSubmit}
        className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nama Promo" htmlFor="promo-name" required>
            <Input
              id="promo-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mis. Diskon Akhir Pekan"
              required
            />
          </Field>
          <Field label="Tipe Promo" htmlFor="promo-type" required>
            <Select
              id="promo-type"
              value={type}
              disabled={!!editing}
              onChange={(e) => setType(e.target.value as PromoType)}
            >
              {Object.entries(PROMO_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {type === 'CODE' ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Kode Voucher" htmlFor="promo-code" required>
                <Input
                  id="promo-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="HEMAT10"
                  required
                />
              </Field>
              <Field label="Jenis Diskon" htmlFor="promo-disc-type">
                <Select
                  id="promo-disc-type"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as PromoDiscountType)}
                >
                  <option value="PERCENT">Persen (%)</option>
                  <option value="AMOUNT">Nominal (Rp)</option>
                </Select>
              </Field>
              <Field
                label={discountType === 'PERCENT' ? 'Nilai (%)' : 'Nilai (Rp)'}
                htmlFor="promo-code-val"
                required
              >
                <NumericInput
                  id="promo-code-val"
                  value={codeValue}
                  onChange={(e) => setCodeValue(e.target.value)}
                  required
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Maksimal Diskon (Rp, Opsional)" htmlFor="promo-max-disc">
                <NumericInput
                  id="promo-max-disc"
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  placeholder="0 = tanpa batas"
                />
              </Field>
              <Field label="Minimal Belanja (Rp, Opsional)" htmlFor="promo-min-buy">
                <NumericInput
                  id="promo-min-buy"
                  value={minPurchase}
                  onChange={(e) => setMinPurchase(e.target.value)}
                  placeholder="0"
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-4 text-pos-xs text-fg">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={excludePackages}
                  onChange={(e) => setExcludePackages(e.target.checked)}
                />
                Kecualikan item Paket Bundling
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={excludeDiscounted}
                  onChange={(e) => setExcludeDiscounted(e.target.checked)}
                />
                Kecualikan item yang sudah didiskon
              </label>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {type === 'MIN_QTY' ? (
                <Field label="Minimal Qty" htmlFor="promo-min-qty" required>
                  <NumericInput
                    id="promo-min-qty"
                    value={minQty}
                    onChange={(e) => setMinQty(e.target.value)}
                    required
                  />
                </Field>
              ) : null}
              {type === 'BUY_X_GET_Y' ? (
                <>
                  <Field label="Beli Qty (X)" htmlFor="promo-buy-qty" required>
                    <NumericInput
                      id="promo-buy-qty"
                      value={buyQty}
                      onChange={(e) => setBuyQty(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Dapat Qty (Y)" htmlFor="promo-get-qty" required>
                    <NumericInput
                      id="promo-get-qty"
                      value={getQty}
                      onChange={(e) => setGetQty(e.target.value)}
                      required
                    />
                  </Field>
                </>
              ) : null}
              <Field label="Jenis Reward" htmlFor="promo-reward-type">
                <Select
                  id="promo-reward-type"
                  value={rewardType}
                  onChange={(e) => setRewardType(e.target.value as PromoRewardType)}
                >
                  <option value="PERCENT">Diskon (%)</option>
                  <option value="AMOUNT">Potongan Nominal (Rp)</option>
                  <option value="FIXED_PRICE">Harga Tetap (Rp)</option>
                  <option value="FREE">Gratis (100%)</option>
                </Select>
              </Field>
              {rewardType !== 'FREE' ? (
                <Field
                  label={rewardType === 'PERCENT' ? 'Nilai (%)' : 'Nilai (Rp)'}
                  htmlFor="promo-reward-val"
                  required
                >
                  <NumericInput
                    id="promo-reward-val"
                    value={rewardValue}
                    onChange={(e) => setRewardValue(e.target.value)}
                    required
                  />
                </Field>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-pos-sm font-medium text-fg">Target Produk / Kategori</span>
                <Button type="button" size="sm" variant="neutral" onClick={addTargetRow}>
                  <Plus className="size-4" /> Tambah Target
                </Button>
              </div>
              {targets.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded border border-border bg-bg-muted/40 p-2 sm:grid-cols-12"
                >
                  <Select
                    className="sm:col-span-3"
                    value={row.targetKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as 'PRODUCT' | 'CATEGORY'
                      const nextId =
                        nextKind === 'CATEGORY'
                          ? (categories[0]?.id ?? '')
                          : (products[0]?.id ?? '')
                      setTargets((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, targetKind: nextKind, targetId: nextId } : item,
                        ),
                      )
                    }}
                  >
                    <option value="PRODUCT">Produk</option>
                    <option value="CATEGORY">Kategori</option>
                  </Select>
                  <Select
                    className="sm:col-span-4"
                    value={row.targetId}
                    onChange={(e) =>
                      setTargets((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, targetId: e.target.value } : item,
                        ),
                      )
                    }
                  >
                    <option value="">-- Pilih --</option>
                    {row.targetKind === 'PRODUCT'
                      ? products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))
                      : categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                  </Select>
                  <Select
                    className="sm:col-span-2"
                    value={row.role}
                    onChange={(e) =>
                      setTargets((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, role: e.target.value as PromoRole } : item,
                        ),
                      )
                    }
                  >
                    <option value="TRIGGER">TRIGGER</option>
                    <option value="REWARD">REWARD</option>
                  </Select>
                  <NumericInput
                    className="sm:col-span-2"
                    value={String(row.qty)}
                    onChange={(e) =>
                      setTargets((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, qty: Math.max(1, Number(e.target.value) || 1) } : item,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="sm:col-span-1"
                    onClick={() => setTargets((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Hapus target"
                  >
                    <Trash2 className="size-4 text-danger" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Prioritas" htmlFor="promo-priority">
            <NumericInput
              id="promo-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            />
          </Field>
          <Field label="Maks. Aplikasi / Struk" htmlFor="promo-max-apps">
            <NumericInput
              id="promo-max-apps"
              value={maxApps}
              onChange={(e) => setMaxApps(e.target.value)}
              placeholder="Tak terbatas"
            />
          </Field>
          <Field label="Kuota Total" htmlFor="promo-quota">
            <NumericInput
              id="promo-quota"
              value={quota}
              onChange={(e) => setQuota(e.target.value)}
              placeholder="Tak terbatas"
            />
          </Field>
        </div>

        <PromoScheduleFields
          idPrefix="promo"
          outlets={outlets}
          state={schedule}
          onChange={setSchedule}
        />
      </form>
    </Sheet>
  )
}
