'use client'

import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Banner, Skeleton } from '@/components/ui/feedback'
import { Field } from '@/components/ui/field'
import { Input, NumericInput, Select } from '@/components/ui/input'
import { toastApiError } from '@/components/ui/toaster'
import { useActiveOutletId, useOutlets } from '@/features/admin/outlets/hooks/useOutlets'
import { PromoPlanGateBanner } from '@/features/admin/promos/components/PromoPlanGateBanner'
import {
  PromoScheduleFields,
  type PromoScheduleErrors,
  type PromoScheduleState,
} from '@/features/admin/promos/components/PromoScheduleFields'
import {
  useCreatePromo,
  useMultiOutletCatalog,
  usePromoDetail,
  usePromoEngineAccess,
  useUpdatePromo,
  useUpdatePromoStatus,
} from '@/features/admin/promos/hooks/usePromos'
import {
  PROMO_TYPE_LABELS,
  formatActiveDays,
  formatPromoDateTimeId,
  formatPromoRuleSummary,
  fromDatetimeLocalValue,
  normalizeTimeValue,
  parseDatetimeLocalWib,
  parseLocalizedInt,
  parseLocalizedNumber,
  promoTypeAllowedTargetKinds,
  promoTypeSupportsTargets,
  promoTypeUsesRole,
  promoTypeUsesTargetQty,
  toDatetimeLocalValue,
} from '@/features/admin/promos/lib/promo-helpers'
import { PageHeader } from '@/features/admin/shell/PageHeader'
import { toMajor, toMinor } from '@/lib/money'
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
  key: string
  targetKind: 'PRODUCT' | 'CATEGORY'
  targetId: string
  role: PromoRole
  qty: string
}

type FormErrors = {
  name?: string
  code?: string
  codeValue?: string
  maxDiscount?: string
  minPurchase?: string
  minQty?: string
  buyQty?: string
  getQty?: string
  rewardValue?: string
  targets?: string
  targetQtyByKey: Record<string, string>
  priority?: string
  maxApps?: string
  quota?: string
  schedule: PromoScheduleErrors
}

const EMPTY_ERRORS: FormErrors = {
  targetQtyByKey: {},
  schedule: {},
}

export function PromoCreateForm() {
  return <PromoFormShell editing={null} />
}

export function PromoEditForm({ promoId }: { promoId: string }) {
  const { data: promo, isPending, error } = usePromoDetail(promoId)

  if (isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          href="/admin/promos"
          className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Daftar Promo
        </Link>
        <Skeleton className="h-[65vh] w-full" />
      </div>
    )
  }

  if (error || !promo) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          href="/admin/promos"
          className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Daftar Promo
        </Link>
        <Banner tone="danger">Promo tidak ditemukan atau sudah dihapus.</Banner>
      </div>
    )
  }

  return <PromoFormShell key={promo.id} editing={promo} />
}

function PromoFormShell({ editing }: { editing: PromoView | null }) {
  const router = useRouter()
  const { hasAccess, isPending: isAccessPending, planName } = usePromoEngineAccess()
  const { data: outlets = [], isPending: outletsLoading } = useOutlets()
  const activeOutletId = useActiveOutletId()
  const createPromo = useCreatePromo()
  const updatePromo = useUpdatePromo()
  const updatePromoStatus = useUpdatePromoStatus()

  const rowSeqRef = React.useRef((editing?.products.length ?? 0) + 1)
  const nextRowKey = () => {
    rowSeqRef.current += 1
    return `target-${rowSeqRef.current}`
  }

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
    editing?.max_applications != null && editing.max_applications >= 1
      ? String(editing.max_applications)
      : '',
  )
  const [quota, setQuota] = React.useState(
    editing?.quota != null && editing.quota >= 1 ? String(editing.quota) : '',
  )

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
    initCodeRule?.max_discount != null && initCodeRule.max_discount > 0
      ? String(toMajor(initCodeRule.max_discount))
      : '',
  )
  const [minPurchase, setMinPurchase] = React.useState(
    initCodeRule?.min_purchase != null && initCodeRule.min_purchase > 0
      ? String(toMajor(initCodeRule.min_purchase))
      : '',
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
    (editing?.products ?? []).map((p, i) => ({
      key: p.id || `target-${i + 1}`,
      targetKind: p.category_id ? 'CATEGORY' : 'PRODUCT',
      targetId: p.category_id ?? p.product_id ?? '',
      role: p.role,
      qty: String(Math.max(1, p.qty)),
    })),
  )

  const [schedule, setSchedule] = React.useState<PromoScheduleState>(() => ({
    allOutlets: editing?.all_outlets ?? true,
    outletIds: editing?.outlet_ids ?? [],
    startAt: toDatetimeLocalValue(editing?.start_at ?? new Date().toISOString()),
    endAt: toDatetimeLocalValue(editing?.end_at),
    activeDays: editing?.active_days ?? 127,
    startTime: normalizeTimeValue(editing?.start_time),
    endTime: normalizeTimeValue(editing?.end_time),
  }))

  const [errors, setErrors] = React.useState<FormErrors>(EMPTY_ERRORS)

  const catalogOutletIds = React.useMemo(() => {
    if (schedule.allOutlets) {
      if (outlets.length > 0) return outlets.map((o) => o.id)
      return activeOutletId ? [activeOutletId] : []
    }
    return schedule.outletIds
  }, [schedule.allOutlets, schedule.outletIds, outlets, activeOutletId])

  const catalog = useMultiOutletCatalog(catalogOutletIds, outlets)
  const isCatalogLoading = (schedule.allOutlets && outletsLoading) || catalog.isPending

  const productById = React.useMemo(
    () => new Map(catalog.products.map((p) => [p.id, p])),
    [catalog.products],
  )
  const categoryById = React.useMemo(
    () => new Map(catalog.categories.map((c) => [c.id, c])),
    [catalog.categories],
  )

  const allowedKinds = promoTypeAllowedTargetKinds(type)
  const usesRole = promoTypeUsesRole(type)
  const usesQty = promoTypeUsesTargetQty(type)
  const locked = !isAccessPending && !hasAccess

  const handleTypeChange = (nextType: PromoType) => {
    if (editing || nextType === type) return
    setType(nextType)
    setTargets([])
    setErrors((prev) => ({
      ...prev,
      code: undefined,
      codeValue: undefined,
      maxDiscount: undefined,
      minPurchase: undefined,
      minQty: undefined,
      buyQty: undefined,
      getQty: undefined,
      rewardValue: undefined,
      targets: undefined,
      targetQtyByKey: {},
    }))
  }

  const addTargetRow = () => {
    const defaultKind = allowedKinds[0] ?? 'PRODUCT'
    const defaultId =
      defaultKind === 'CATEGORY'
        ? (catalog.categories[0]?.id ?? '')
        : (catalog.products[0]?.id ?? '')
    setTargets((prev) => [
      ...prev,
      {
        key: nextRowKey(),
        targetKind: defaultKind,
        targetId: defaultId,
        role: 'TRIGGER',
        qty: '1',
      },
    ])
    setErrors((prev) => ({ ...prev, targets: undefined }))
  }

  const validatePositiveIntBlur = (
    raw: string,
    onError: (msg: string | undefined) => void,
  ) => {
    const parsed = parseLocalizedInt(raw)
    if (parsed === null || Number.isNaN(parsed) || parsed < 1) {
      onError('Minimal 1.')
    } else {
      onError(undefined)
    }
  }

  const previewRule = React.useMemo<PromoRuleDto>(() => {
    if (type === 'CODE') {
      const valNum = parseLocalizedNumber(codeValue)
      const safeVal = valNum !== null && Number.isFinite(valNum) ? Math.max(0, valNum) : 0
      const maxDiscNum = discountType === 'PERCENT' ? parseLocalizedNumber(maxDiscount) : null
      const minBuyNum = parseLocalizedNumber(minPurchase)
      return {
        discount_type: discountType,
        value: discountType === 'AMOUNT' ? toMinor(safeVal) : safeVal,
        max_discount:
          maxDiscNum !== null && Number.isFinite(maxDiscNum) && maxDiscNum > 0
            ? toMinor(maxDiscNum)
            : null,
        min_purchase:
          minBuyNum !== null && Number.isFinite(minBuyNum) && minBuyNum > 0
            ? toMinor(minBuyNum)
            : null,
        exclude_packages: excludePackages,
        exclude_discounted_items: excludeDiscounted,
      }
    }
    const rNum = rewardType === 'FREE' ? 0 : parseLocalizedNumber(rewardValue)
    const safeRVal = rNum !== null && Number.isFinite(rNum) ? Math.max(0, rNum) : 0
    const reward = {
      type: rewardType,
      value: rewardType === 'PERCENT' || rewardType === 'FREE' ? safeRVal : toMinor(safeRVal),
    }
    if (type === 'MIN_QTY') {
      const m = parseLocalizedInt(minQty)
      return { min_qty: m !== null && Number.isFinite(m) && m >= 1 ? m : 1, reward }
    }
    if (type === 'BUY_X_GET_Y') {
      const b = parseLocalizedInt(buyQty)
      const g = parseLocalizedInt(getQty)
      return {
        buy_qty: b !== null && Number.isFinite(b) && b >= 1 ? b : 1,
        get_qty: g !== null && Number.isFinite(g) && g >= 1 ? g : 1,
        reward,
      }
    }
    return { reward }
  }, [
    type,
    codeValue,
    discountType,
    maxDiscount,
    minPurchase,
    excludePackages,
    excludeDiscounted,
    rewardType,
    rewardValue,
    minQty,
    buyQty,
    getQty,
  ])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (locked) return

    const nextErrors: FormErrors = {
      targetQtyByKey: {},
      schedule: {},
    }

    if (!name.trim()) {
      nextErrors.name = 'Nama promo wajib diisi.'
    }

    let builtRule: PromoRuleDto | null = null

    if (type === 'CODE') {
      if (!code.trim()) {
        nextErrors.code = 'Kode voucher wajib diisi.'
      }
      const valNum = parseLocalizedNumber(codeValue)
      if (valNum === null || Number.isNaN(valNum) || valNum <= 0) {
        nextErrors.codeValue = 'Nilai diskon wajib lebih dari 0.'
      } else if (discountType === 'PERCENT' && valNum > 100) {
        nextErrors.codeValue = 'Persentase diskon maksimal 100%.'
      }

      let maxDiscMinor: number | null = null
      if (discountType === 'PERCENT') {
        const mdNum = parseLocalizedNumber(maxDiscount)
        if (Number.isNaN(mdNum) || (mdNum !== null && mdNum < 0)) {
          nextErrors.maxDiscount = 'Maksimal diskon tidak boleh negatif.'
        } else if (mdNum !== null && mdNum > 0) {
          maxDiscMinor = toMinor(mdNum)
        }
      }

      let minBuyMinor: number | null = null
      const mbNum = parseLocalizedNumber(minPurchase)
      if (Number.isNaN(mbNum) || (mbNum !== null && mbNum < 0)) {
        nextErrors.minPurchase = 'Minimal belanja tidak boleh negatif.'
      } else if (mbNum !== null && mbNum > 0) {
        minBuyMinor = toMinor(mbNum)
      }

      if (valNum !== null && Number.isFinite(valNum)) {
        builtRule = {
          discount_type: discountType,
          value: discountType === 'AMOUNT' ? toMinor(valNum) : valNum,
          max_discount: maxDiscMinor,
          min_purchase: minBuyMinor,
          exclude_packages: excludePackages,
          exclude_discounted_items: excludeDiscounted,
        }
      }
    } else {
      const rValNum = rewardType === 'FREE' ? 0 : parseLocalizedNumber(rewardValue)
      if (rewardType !== 'FREE') {
        if (rValNum === null || Number.isNaN(rValNum)) {
          nextErrors.rewardValue = 'Nilai reward wajib diisi.'
        } else if (rewardType === 'PERCENT' && (rValNum <= 0 || rValNum > 100)) {
          nextErrors.rewardValue = 'Persentase diskon harus antara 1% hingga 100%.'
        } else if (rewardType === 'AMOUNT' && rValNum <= 0) {
          nextErrors.rewardValue = 'Potongan nominal harus lebih dari 0.'
        } else if (rewardType === 'FIXED_PRICE' && rValNum < 0) {
          nextErrors.rewardValue = 'Harga tetap tidak boleh negatif.'
        }
      }

      const safeRVal = rValNum !== null && Number.isFinite(rValNum) ? rValNum : 0
      const reward = {
        type: rewardType,
        value: rewardType === 'PERCENT' || rewardType === 'FREE' ? safeRVal : toMinor(safeRVal),
      }

      if (type === 'MIN_QTY') {
        const mNum = parseLocalizedInt(minQty)
        if (mNum === null || Number.isNaN(mNum) || mNum < 1) {
          nextErrors.minQty = 'Minimal qty minimal 1.'
        } else {
          builtRule = { min_qty: mNum, reward }
        }
      } else if (type === 'BUY_X_GET_Y') {
        const bNum = parseLocalizedInt(buyQty)
        const gNum = parseLocalizedInt(getQty)
        if (bNum === null || Number.isNaN(bNum) || bNum < 1) {
          nextErrors.buyQty = 'Beli Qty (X) minimal 1.'
        }
        if (gNum === null || Number.isNaN(gNum) || gNum < 1) {
          nextErrors.getQty = 'Dapat Qty (Y) minimal 1.'
        }
        if (bNum && gNum && bNum >= 1 && gNum >= 1) {
          builtRule = { buy_qty: bNum, get_qty: gNum, reward }
        }
      } else {
        builtRule = { reward }
      }
    }

    // Validate targets
    const productInputs: PromoProductInputDto[] = []
    if (promoTypeSupportsTargets(type)) {
      if (targets.length === 0) {
        nextErrors.targets = 'Tambahkan minimal satu produk atau kategori target promo.'
      } else {
        const seen = new Set<string>()
        for (const row of targets) {
          if (!row.targetId) {
            nextErrors.targets = 'Semua baris target wajib dipilih itemnya atau dihapus.'
            continue
          }
          const normalizedKind = allowedKinds.includes(row.targetKind)
            ? row.targetKind
            : allowedKinds[0]
          if (!isCatalogLoading) {
            const exists =
              normalizedKind === 'CATEGORY'
                ? categoryById.has(row.targetId)
                : productById.has(row.targetId)
            if (!exists) {
              nextErrors.targets =
                'Terdapat produk atau kategori target yang tidak berada di outlet terpilih. Hapus item tersebut atau pilih kembali outlet pemiliknya sebelum menyimpan.'
              continue
            }
          }
          const normalizedRole: PromoRole = usesRole ? row.role : 'TRIGGER'

          let normalizedQty = 1
          if (usesQty) {
            const parsedQty = parseLocalizedInt(row.qty)
            if (parsedQty === null || Number.isNaN(parsedQty) || parsedQty < 1) {
              nextErrors.targetQtyByKey[row.key] = 'Qty minimal 1.'
              continue
            }
            normalizedQty = parsedQty
          }

          const dedupeKey = `${normalizedKind}:${row.targetId}:${normalizedRole}`
          if (seen.has(dedupeKey)) {
            nextErrors.targets = 'Terdapat target promo yang duplikat.'
            continue
          }
          seen.add(dedupeKey)

          productInputs.push({
            product_id: normalizedKind === 'PRODUCT' ? row.targetId : null,
            category_id: normalizedKind === 'CATEGORY' ? row.targetId : null,
            role: normalizedRole,
            qty: normalizedQty,
          })
        }

        if (
          type === 'BUY_X_GET_Y' &&
          !nextErrors.targets &&
          !productInputs.some((t) => t.role === 'TRIGGER')
        ) {
          nextErrors.targets = 'Promo Beli X Gratis Y wajib memiliki minimal satu target Syarat (TRIGGER).'
        }
      }
    }

    // Validate limits
    const parsedPriority = parseLocalizedInt(priority)
    if (Number.isNaN(parsedPriority)) {
      nextErrors.priority = 'Prioritas harus berupa bilangan bulat.'
    }

    const parsedMaxApps = parseLocalizedInt(maxApps)
    if (Number.isNaN(parsedMaxApps) || (parsedMaxApps !== null && parsedMaxApps < 0)) {
      nextErrors.maxApps = 'Maks. aplikasi tidak boleh negatif.'
    }

    const parsedQuota = parseLocalizedInt(quota)
    if (Number.isNaN(parsedQuota) || (parsedQuota !== null && parsedQuota < 0)) {
      nextErrors.quota = 'Kuota tidak boleh negatif.'
    }

    // Validate schedule
    if (!schedule.allOutlets && schedule.outletIds.length === 0) {
      nextErrors.schedule.outlets = 'Pilih minimal satu outlet atau centang Semua Outlet.'
    }
    const startDate = parseDatetimeLocalWib(schedule.startAt)
    if (!startDate) {
      nextErrors.schedule.startAt = 'Tanggal & jam mulai berlaku wajib diisi.'
    }
    if (schedule.endAt) {
      const endDate = parseDatetimeLocalWib(schedule.endAt)
      if (!endDate) {
        nextErrors.schedule.endAt = 'Tanggal berakhir tidak valid.'
      } else if (startDate && endDate.getTime() <= startDate.getTime()) {
        nextErrors.schedule.endAt = 'Waktu berakhir harus lebih lambat dari waktu mulai.'
      }
    }

    const startTimeNorm = normalizeTimeValue(schedule.startTime)
    const endTimeNorm = normalizeTimeValue(schedule.endTime)
    if (Boolean(startTimeNorm) !== Boolean(endTimeNorm)) {
      nextErrors.schedule.time = 'Jam mulai dan jam selesai wajib diisi berpasangan.'
    }

    const hasErrors = Boolean(
      nextErrors.name ||
        nextErrors.code ||
        nextErrors.codeValue ||
        nextErrors.maxDiscount ||
        nextErrors.minPurchase ||
        nextErrors.minQty ||
        nextErrors.buyQty ||
        nextErrors.getQty ||
        nextErrors.rewardValue ||
        nextErrors.targets ||
        Object.keys(nextErrors.targetQtyByKey).length > 0 ||
        nextErrors.priority ||
        nextErrors.maxApps ||
        nextErrors.quota ||
        nextErrors.schedule.outlets ||
        nextErrors.schedule.startAt ||
        nextErrors.schedule.endAt ||
        nextErrors.schedule.time ||
        !builtRule,
    )

    setErrors(nextErrors)
    if (hasErrors || !builtRule) {
      toast.error('Periksa kembali isian formulir yang ditandai.')
      return
    }

    const finalMaxApps = parsedMaxApps !== null && parsedMaxApps >= 1 ? parsedMaxApps : null
    const finalQuota = parsedQuota !== null && parsedQuota >= 1 ? parsedQuota : null

    const common = {
      name: name.trim(),
      code: type === 'CODE' ? code.trim().toUpperCase() : null,
      rule: builtRule,
      priority: parsedPriority ?? 0,
      max_applications: finalMaxApps,
      quota: finalQuota,
      start_at: fromDatetimeLocalValue(schedule.startAt),
      end_at: schedule.endAt ? fromDatetimeLocalValue(schedule.endAt) : null,
      active_days: schedule.activeDays,
      start_time: startTimeNorm || null,
      end_time: endTimeNorm || null,
      outlet_ids: schedule.allOutlets ? [] : schedule.outletIds,
      products: type === 'CODE' ? [] : productInputs,
    }

    try {
      if (editing) {
        const updated = await updatePromo.mutateAsync({
          id: editing.id,
          type: editing.type,
          input: common,
        })
        if (
          editing.status === 'QUOTA_EXHAUSTED' &&
          updated.status === 'QUOTA_EXHAUSTED' &&
          (finalQuota === null || finalQuota > editing.used_count)
        ) {
          await updatePromoStatus.mutateAsync({ id: editing.id, status: 'ACTIVE' })
        }
        toast.success('Promo diperbarui.')
      } else {
        await createPromo.mutateAsync({ ...common, type })
        toast.success('Promo berhasil dibuat.')
      }
      router.push('/admin/promos')
    } catch (err) {
      toastApiError(err, 'Gagal menyimpan promo')
    }
  }

  const busy = createPromo.isPending || updatePromo.isPending || updatePromoStatus.isPending

  const selectedOutletLabel = schedule.allOutlets
    ? `Semua Outlet (${outlets.length})`
    : schedule.outletIds.length > 0
      ? outlets
          .filter((o) => schedule.outletIds.includes(o.id))
          .map((o) => o.name)
          .join(', ')
      : 'Belum dipilih'

  return (
    <div className="flex flex-col gap-5 pb-8">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/promos"
          className="inline-flex w-fit items-center gap-1.5 text-pos-xs font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke Daftar Promo
        </Link>

        <PageHeader
          title={editing ? `Edit Promo - ${editing.name}` : 'Buat Promo Baru'}
          description="Atur aturan diskon, target produk/kategori, kuota pemakaian, dan jadwal berlaku promo."
          action={
            editing ? (
              <Badge
                tone={
                  editing.status === 'ACTIVE'
                    ? 'success'
                    : editing.status === 'QUOTA_EXHAUSTED'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {editing.status === 'ACTIVE'
                  ? 'Aktif'
                  : editing.status === 'QUOTA_EXHAUSTED'
                    ? 'Kuota Habis'
                    : 'Nonaktif'}
              </Badge>
            ) : null
          }
        />
      </div>

      {locked ? <PromoPlanGateBanner planName={planName} /> : null}

      {editing?.status === 'QUOTA_EXHAUSTED' ? (
        <Banner tone="warning" title="Kuota promo telah habis">
          Promo ini sudah mencapai batas pemakaian ({editing.used_count}/{editing.quota ?? 0}).
          Naikkan Kuota Total di atas {editing.used_count} atau kosongkan batas kuota lalu simpan
          untuk mengaktifkan kembali promo ini.
        </Banner>
      ) : null}

      <form
        id="promo-form"
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
      >
        <div className="flex flex-col gap-5 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Info Utama</CardTitle>
              <CardDescription>Identitas dan jenis mekanisme promo.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nama Promo" htmlFor="promo-name" required error={errors.name}>
                <Input
                  id="promo-name"
                  value={name}
                  maxLength={100}
                  disabled={locked}
                  invalid={Boolean(errors.name)}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (errors.name) setErrors((p) => ({ ...p, name: undefined }))
                  }}
                  placeholder="Mis. Diskon Akhir Pekan"
                  required
                />
              </Field>

              <Field
                label="Tipe Promo"
                htmlFor="promo-type"
                required
                hint={editing ? 'Tipe promo tidak dapat diubah setelah dibuat.' : undefined}
              >
                <Select
                  id="promo-type"
                  value={type}
                  disabled={!!editing || locked}
                  onChange={(e) => handleTypeChange(e.target.value as PromoType)}
                >
                  {Object.entries(PROMO_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>

              {type === 'CODE' ? (
                <Field
                  label="Kode Voucher"
                  htmlFor="promo-code"
                  required
                  hint="Otomatis huruf kapital. Pelanggan atau kasir memasukkan kode ini."
                  error={errors.code}
                  className="sm:col-span-2"
                >
                  <Input
                    id="promo-code"
                    value={code}
                    maxLength={50}
                    disabled={locked}
                    invalid={Boolean(errors.code)}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase())
                      if (errors.code) setErrors((p) => ({ ...p, code: undefined }))
                    }}
                    placeholder="HEMAT10"
                    className="font-mono uppercase"
                    required
                  />
                </Field>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Aturan Diskon</CardTitle>
              <CardDescription>
                {type === 'CODE'
                  ? 'Voucher diskon berlaku pada total pesanan yang memenuhi syarat.'
                  : 'Tentukan besaran reward dan syarat aktivasi promo.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {type === 'CODE' ? (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Jenis Diskon" htmlFor="promo-disc-type">
                      <Select
                        id="promo-disc-type"
                        value={discountType}
                        disabled={locked}
                        onChange={(e) => {
                          const next = e.target.value as PromoDiscountType
                          setDiscountType(next)
                          setErrors((p) => ({ ...p, codeValue: undefined, maxDiscount: undefined }))
                        }}
                      >
                        <option value="PERCENT">Persen (%)</option>
                        <option value="AMOUNT">Nominal (Rp)</option>
                      </Select>
                    </Field>

                    <Field
                      label={discountType === 'PERCENT' ? 'Nilai (%)' : 'Nilai (Rp)'}
                      htmlFor="promo-code-val"
                      required
                      error={errors.codeValue}
                    >
                      <NumericInput
                        id="promo-code-val"
                        value={codeValue}
                        disabled={locked}
                        invalid={Boolean(errors.codeValue)}
                        onChange={(e) => {
                          setCodeValue(e.target.value)
                          if (errors.codeValue) setErrors((p) => ({ ...p, codeValue: undefined }))
                        }}
                        placeholder={discountType === 'PERCENT' ? '10' : '15000'}
                        required
                      />
                    </Field>

                    {discountType === 'PERCENT' ? (
                      <Field
                        label="Maksimal Diskon (Rp, Opsional)"
                        htmlFor="promo-max-disc"
                        hint="Kosongkan jika tidak ada batas maksimal potongan."
                        error={errors.maxDiscount}
                      >
                        <NumericInput
                          id="promo-max-disc"
                          value={maxDiscount}
                          disabled={locked}
                          invalid={Boolean(errors.maxDiscount)}
                          onChange={(e) => {
                            setMaxDiscount(e.target.value)
                            if (errors.maxDiscount) {
                              setErrors((p) => ({ ...p, maxDiscount: undefined }))
                            }
                          }}
                          placeholder="Tanpa batas"
                        />
                      </Field>
                    ) : null}

                    <Field
                      label="Minimal Belanja (Rp, Opsional)"
                      htmlFor="promo-min-buy"
                      hint="Kosongkan jika tidak ada minimal belanja."
                      error={errors.minPurchase}
                    >
                      <NumericInput
                        id="promo-min-buy"
                        value={minPurchase}
                        disabled={locked}
                        invalid={Boolean(errors.minPurchase)}
                        onChange={(e) => {
                          setMinPurchase(e.target.value)
                          if (errors.minPurchase) {
                            setErrors((p) => ({ ...p, minPurchase: undefined }))
                          }
                        }}
                        placeholder="Tanpa minimal"
                      />
                    </Field>
                  </div>

                  <div className="flex flex-wrap gap-4 border-t border-border pt-3 text-pos-xs text-fg">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={excludePackages}
                        disabled={locked}
                        onChange={(e) => setExcludePackages(e.target.checked)}
                      />
                      Kecualikan item Paket Bundling
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={excludeDiscounted}
                        disabled={locked}
                        onChange={(e) => setExcludeDiscounted(e.target.checked)}
                      />
                      Kecualikan item yang sudah didiskon
                    </label>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {type === 'MIN_QTY' ? (
                    <Field
                      label="Minimal Qty"
                      htmlFor="promo-min-qty"
                      required
                      error={errors.minQty}
                    >
                      <NumericInput
                        id="promo-min-qty"
                        value={minQty}
                        disabled={locked}
                        invalid={Boolean(errors.minQty)}
                        onChange={(e) => {
                          setMinQty(e.target.value)
                          if (errors.minQty) setErrors((p) => ({ ...p, minQty: undefined }))
                        }}
                        onBlur={() =>
                          validatePositiveIntBlur(minQty, (msg) =>
                            setErrors((p) => ({ ...p, minQty: msg })),
                          )
                        }
                        required
                      />
                    </Field>
                  ) : null}

                  {type === 'BUY_X_GET_Y' ? (
                    <>
                      <Field
                        label="Beli Qty (X)"
                        htmlFor="promo-buy-qty"
                        required
                        error={errors.buyQty}
                      >
                        <NumericInput
                          id="promo-buy-qty"
                          value={buyQty}
                          disabled={locked}
                          invalid={Boolean(errors.buyQty)}
                          onChange={(e) => {
                            setBuyQty(e.target.value)
                            if (errors.buyQty) setErrors((p) => ({ ...p, buyQty: undefined }))
                          }}
                          onBlur={() =>
                            validatePositiveIntBlur(buyQty, (msg) =>
                              setErrors((p) => ({ ...p, buyQty: msg })),
                            )
                          }
                          required
                        />
                      </Field>
                      <Field
                        label="Dapat Qty (Y)"
                        htmlFor="promo-get-qty"
                        required
                        error={errors.getQty}
                      >
                        <NumericInput
                          id="promo-get-qty"
                          value={getQty}
                          disabled={locked}
                          invalid={Boolean(errors.getQty)}
                          onChange={(e) => {
                            setGetQty(e.target.value)
                            if (errors.getQty) setErrors((p) => ({ ...p, getQty: undefined }))
                          }}
                          onBlur={() =>
                            validatePositiveIntBlur(getQty, (msg) =>
                              setErrors((p) => ({ ...p, getQty: msg })),
                            )
                          }
                          required
                        />
                      </Field>
                    </>
                  ) : null}

                  <Field label="Jenis Reward" htmlFor="promo-reward-type">
                    <Select
                      id="promo-reward-type"
                      value={rewardType}
                      disabled={locked}
                      onChange={(e) => {
                        setRewardType(e.target.value as PromoRewardType)
                        if (errors.rewardValue) {
                          setErrors((p) => ({ ...p, rewardValue: undefined }))
                        }
                      }}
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
                      error={errors.rewardValue}
                    >
                      <NumericInput
                        id="promo-reward-val"
                        value={rewardValue}
                        disabled={locked}
                        invalid={Boolean(errors.rewardValue)}
                        onChange={(e) => {
                          setRewardValue(e.target.value)
                          if (errors.rewardValue) {
                            setErrors((p) => ({ ...p, rewardValue: undefined }))
                          }
                        }}
                        required
                      />
                    </Field>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          {promoTypeSupportsTargets(type) ? (
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <CardTitle>Target Produk / Kategori</CardTitle>
                  <CardDescription>
                    {type === 'PRODUCT_DISCOUNT' && 'Pilih produk yang mendapatkan diskon.'}
                    {type === 'CATEGORY_DISCOUNT' && 'Pilih kategori menu yang mendapatkan diskon.'}
                    {type === 'MIN_QTY' && 'Pilih produk atau kategori yang dihitung dalam syarat minimal qty.'}
                    {type === 'BUY_X_GET_Y' &&
                      'Tentukan item Syarat (TRIGGER) dan opsional item Hadiah (REWARD). Kosongkan hadiah jika berlaku pada item yang sama.'}
                    {type === 'COMBO' &&
                      'Tentukan daftar item dan jumlah masing-masing yang wajib dibeli dalam satu paket combo.'}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="neutral"
                  disabled={locked}
                  onClick={addTargetRow}
                >
                  <Plus className="size-4" aria-hidden="true" /> Tambah Target
                </Button>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {isCatalogLoading ? (
                  <p className="text-pos-xs text-fg-muted">
                    Memuat katalog produk dan kategori dari outlet terpilih…
                  </p>
                ) : catalogOutletIds.length === 0 ? (
                  <Banner tone="warning">
                    Pilih minimal satu outlet pada bagian Jadwal & Outlet untuk menampilkan katalog.
                  </Banner>
                ) : null}

                {targets.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border-strong p-4 text-center text-pos-sm text-fg-muted">
                    Belum ada target ditambahkan. Klik &quot;Tambah Target&quot; untuk memilih item.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {targets.map((row) => {
                      const effectiveKind = allowedKinds.includes(row.targetKind)
                        ? row.targetKind
                        : allowedKinds[0]
                      const isMissingFromCatalog =
                        Boolean(row.targetId) &&
                        !isCatalogLoading &&
                        (effectiveKind === 'PRODUCT'
                          ? !productById.has(row.targetId)
                          : !categoryById.has(row.targetId))
                      const qtyError = errors.targetQtyByKey[row.key]

                      return (
                        <div
                          key={row.key}
                          className="flex flex-col gap-1.5 rounded-lg border border-border bg-bg-muted/40 p-2.5"
                        >
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                            {allowedKinds.length > 1 ? (
                              <Select
                                className="sm:col-span-3"
                                aria-label="Jenis target"
                                value={effectiveKind}
                                disabled={locked}
                                onChange={(e) => {
                                  const nextKind = e.target.value as 'PRODUCT' | 'CATEGORY'
                                  const nextId =
                                    nextKind === 'CATEGORY'
                                      ? (catalog.categories[0]?.id ?? '')
                                      : (catalog.products[0]?.id ?? '')
                                  setTargets((prev) =>
                                    prev.map((item) =>
                                      item.key === row.key
                                        ? { ...item, targetKind: nextKind, targetId: nextId }
                                        : item,
                                    ),
                                  )
                                }}
                              >
                                <option value="PRODUCT">Produk</option>
                                <option value="CATEGORY">Kategori</option>
                              </Select>
                            ) : null}

                            <Select
                              className={
                                allowedKinds.length === 1
                                  ? 'sm:col-span-11'
                                  : usesRole || usesQty
                                    ? 'sm:col-span-5'
                                    : 'sm:col-span-8'
                              }
                              aria-label={effectiveKind === 'PRODUCT' ? 'Pilih produk' : 'Pilih kategori'}
                              value={row.targetId}
                              disabled={locked}
                              onChange={(e) => {
                                setTargets((prev) =>
                                  prev.map((item) =>
                                    item.key === row.key
                                      ? { ...item, targetKind: effectiveKind, targetId: e.target.value }
                                      : item,
                                  ),
                                )
                                if (errors.targets) setErrors((p) => ({ ...p, targets: undefined }))
                              }}
                            >
                              <option value="">
                                {effectiveKind === 'PRODUCT'
                                  ? '-- Pilih Produk --'
                                  : '-- Pilih Kategori --'}
                              </option>
                              {row.targetId &&
                              ((effectiveKind === 'PRODUCT' && !productById.has(row.targetId)) ||
                                (effectiveKind === 'CATEGORY' && !categoryById.has(row.targetId))) ? (
                                <option value={row.targetId}>
                                  {isCatalogLoading
                                    ? `Memuat item (${row.targetId.slice(0, 8)})…`
                                    : `Target tersimpan (${row.targetId.slice(0, 8)})`}
                                </option>
                              ) : null}
                              {effectiveKind === 'PRODUCT'
                                ? catalog.products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.displayName}
                                    </option>
                                  ))
                                : catalog.categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.displayName}
                                    </option>
                                  ))}
                            </Select>

                            {usesRole ? (
                              <Select
                                className="sm:col-span-3"
                                aria-label="Peran target"
                                value={row.role}
                                disabled={locked}
                                onChange={(e) =>
                                  setTargets((prev) =>
                                    prev.map((item) =>
                                      item.key === row.key
                                        ? { ...item, role: e.target.value as PromoRole }
                                        : item,
                                    ),
                                  )
                                }
                              >
                                <option value="TRIGGER">Syarat (TRIGGER)</option>
                                <option value="REWARD">Hadiah (REWARD)</option>
                              </Select>
                            ) : null}

                            {usesQty ? (
                              <NumericInput
                                className="sm:col-span-3"
                                aria-label="Qty combo"
                                value={row.qty}
                                disabled={locked}
                                invalid={Boolean(qtyError)}
                                placeholder="Qty"
                                onChange={(e) => {
                                  const val = e.target.value
                                  setTargets((prev) =>
                                    prev.map((item) =>
                                      item.key === row.key ? { ...item, qty: val } : item,
                                    ),
                                  )
                                  if (qtyError) {
                                    setErrors((p) => {
                                      const nextQtyErr = { ...p.targetQtyByKey }
                                      delete nextQtyErr[row.key]
                                      return { ...p, targetQtyByKey: nextQtyErr }
                                    })
                                  }
                                }}
                                onBlur={() =>
                                  validatePositiveIntBlur(row.qty, (msg) =>
                                    setErrors((p) => {
                                      const nextQtyErr = { ...p.targetQtyByKey }
                                      if (msg) nextQtyErr[row.key] = msg
                                      else delete nextQtyErr[row.key]
                                      return { ...p, targetQtyByKey: nextQtyErr }
                                    }),
                                  )
                                }
                              />
                            ) : null}

                            <div className="flex justify-end sm:col-span-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={locked}
                                onClick={() => {
                                  setTargets((prev) => prev.filter((item) => item.key !== row.key))
                                  setErrors((p) => {
                                    const nextQtyErr = { ...p.targetQtyByKey }
                                    delete nextQtyErr[row.key]
                                    return { ...p, targetQtyByKey: nextQtyErr }
                                  })
                                }}
                                aria-label="Hapus target"
                              >
                                <Trash2 className="size-4 text-danger" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>

                          {qtyError ? (
                            <p role="alert" className="text-pos-xs text-danger">
                              ⚠ {qtyError}
                            </p>
                          ) : null}

                          {isMissingFromCatalog ? (
                            <p role="alert" className="text-pos-xs text-danger">
                              ⚠ {effectiveKind === 'CATEGORY' ? 'Kategori' : 'Produk'} ini tidak
                              berada di outlet terpilih. Hapus item ini atau pilih kembali outlet
                              pemiliknya sebelum menyimpan.
                            </p>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                )}

                {!isCatalogLoading &&
                catalogOutletIds.length > 0 &&
                allowedKinds.includes('PRODUCT') &&
                catalog.products.length === 0 ? (
                  <p className="text-pos-xs text-fg-muted">
                    Belum ada produk tersedia pada outlet terpilih.
                  </p>
                ) : null}

                {!isCatalogLoading &&
                catalogOutletIds.length > 0 &&
                allowedKinds.includes('CATEGORY') &&
                catalog.categories.length === 0 ? (
                  <p className="text-pos-xs text-fg-muted">
                    Belum ada kategori tersedia pada outlet terpilih.
                  </p>
                ) : null}

                {errors.targets ? (
                  <p role="alert" className="flex items-start gap-1 text-pos-xs text-danger">
                    <span aria-hidden="true">⚠</span>
                    <span>{errors.targets}</span>
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Jadwal & Batasan</CardTitle>
              <CardDescription>Atur prioritas, kuota total, dan periode berlaku promo.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field
                  label="Prioritas"
                  htmlFor="promo-priority"
                  hint="Nilai lebih besar diprioritaskan lebih dulu."
                  error={errors.priority}
                >
                  <NumericInput
                    id="promo-priority"
                    value={priority}
                    disabled={locked}
                    invalid={Boolean(errors.priority)}
                    onChange={(e) => {
                      setPriority(e.target.value)
                      if (errors.priority) setErrors((p) => ({ ...p, priority: undefined }))
                    }}
                  />
                </Field>

                <Field
                  label="Maks. Aplikasi / Struk"
                  htmlFor="promo-max-apps"
                  hint="Kosongkan untuk tak terbatas (minimal 1)."
                  error={errors.maxApps}
                >
                  <NumericInput
                    id="promo-max-apps"
                    value={maxApps}
                    disabled={locked}
                    invalid={Boolean(errors.maxApps)}
                    onChange={(e) => {
                      setMaxApps(e.target.value)
                      if (errors.maxApps) setErrors((p) => ({ ...p, maxApps: undefined }))
                    }}
                    placeholder="Tak terbatas"
                  />
                </Field>

                <Field
                  label="Kuota Total"
                  htmlFor="promo-quota"
                  hint={
                    editing
                      ? `Terpakai saat ini: ${editing.used_count}. Kosongkan untuk tak terbatas.`
                      : 'Kosongkan untuk tak terbatas (minimal 1).'
                  }
                  error={errors.quota}
                >
                  <NumericInput
                    id="promo-quota"
                    value={quota}
                    disabled={locked}
                    invalid={Boolean(errors.quota)}
                    onChange={(e) => {
                      setQuota(e.target.value)
                      if (errors.quota) setErrors((p) => ({ ...p, quota: undefined }))
                    }}
                    placeholder="Tak terbatas"
                  />
                </Field>
              </div>

              <div className="border-t border-border pt-4">
                <PromoScheduleFields
                  idPrefix="promo"
                  outlets={outlets}
                  state={schedule}
                  disabled={locked}
                  errors={errors.schedule}
                  onChange={(next) => {
                    setSchedule(next)
                    setErrors((p) => ({ ...p, schedule: {} }))
                  }}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-6">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan Promo</CardTitle>
              <CardDescription>Pratinjau aturan sebelum disimpan.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-pos-sm">
              <div className="flex flex-col gap-1 rounded-lg border border-border bg-bg-muted/40 p-3">
                <span className="text-pos-xs uppercase tracking-wide text-fg-muted">Promo</span>
                <span className="font-semibold text-fg">{name.trim() || 'Nama belum diisi'}</span>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="neutral">{PROMO_TYPE_LABELS[type]}</Badge>
                  {type === 'CODE' && code.trim() ? (
                    <Badge tone="info" className="font-mono">
                      {code.trim().toUpperCase()}
                    </Badge>
                  ) : null}
                </div>
              </div>

              <SummaryRow label="Aturan" value={formatPromoRuleSummary(type, previewRule)} />
              <SummaryRow label="Outlet" value={selectedOutletLabel} />
              {promoTypeSupportsTargets(type) ? (
                <SummaryRow
                  label="Target Item"
                  value={`${targets.filter((t) => t.targetId).length} item terpilih`}
                />
              ) : null}
              <SummaryRow
                label="Mulai"
                value={(() => {
                  const d = parseDatetimeLocalWib(schedule.startAt)
                  return d ? formatPromoDateTimeId(d.toISOString()) : '—'
                })()}
              />
              <SummaryRow
                label="Berakhir"
                value={(() => {
                  const d = parseDatetimeLocalWib(schedule.endAt)
                  return d ? formatPromoDateTimeId(d.toISOString()) : 'Tanpa batas'
                })()}
              />
              <SummaryRow label="Hari Aktif" value={formatActiveDays(schedule.activeDays)} />
              <SummaryRow
                label="Jam Aktif"
                value={
                  schedule.startTime && schedule.endTime
                    ? `${schedule.startTime} - ${schedule.endTime} WIB`
                    : 'Sepanjang hari'
                }
              />
              <SummaryRow
                label="Kuota / Maks. Aplikasi"
                value={`${quota.trim() && Number(parseLocalizedInt(quota)) >= 1 ? parseLocalizedInt(quota) : '∞'} / ${
                  maxApps.trim() && Number(parseLocalizedInt(maxApps)) >= 1
                    ? parseLocalizedInt(maxApps)
                    : '∞'
                }`}
              />
            </CardContent>
            <CardFooter className="flex-col items-stretch gap-2">
              <Button type="submit" variant="primary" block disabled={busy || locked}>
                {busy ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Buat Promo'}
              </Button>
              <Link
                href="/admin/promos"
                className={buttonVariants({ variant: 'neutral', block: true })}
              >
                Batal
              </Link>
            </CardFooter>
          </Card>
        </div>
      </form>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0">
      <span className="text-pos-xs text-fg-muted">{label}</span>
      <span className="text-right text-pos-xs font-medium text-fg">{value}</span>
    </div>
  )
}
