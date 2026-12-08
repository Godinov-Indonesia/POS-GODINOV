import { adminRequest } from '@/lib/api/admin-client'
import { toMinor } from '@/lib/money'
import type { IsoDateTime, OutletId } from '@/lib/types/api'

export type RestockRecommendationMode = 'since_last_restock' | 'shift'
export type RestockUrgency = 'CRITICAL' | 'SOON' | 'NORMAL'

export type RestockRecommendationItemDto = {
  raw_material_id: string
  raw_material_name?: string
  name?: string
  sku?: string | null
  unit: string
  package_unit?: string | null
  quantity_per_package?: number | null
  deducted_base_units?: number
  deducted_quantity?: number
  deducted_packages?: number
  sold_base_units?: number
  wasted_base_units?: number
  returned_base_units?: number
  remainder_loose_units?: number
  recommended_packages: number
  current_stock?: number
  current_package_stock?: number
  current_loose_stock?: number
  cost_per_unit?: number
  estimated_package_cost?: number
  cost_per_package?: number
  estimated_total_cost?: number
  last_restock_at?: IsoDateTime | null
  last_supplier_name?: string | null
  avg_daily_usage?: number
  estimated_days_left?: number | null
  urgency?: RestockUrgency | string | null
}

export type RestockRecommendationsDto = {
  outlet_id?: string | null
  outlet_name?: string | null
  business_name?: string | null
  mode?: RestockRecommendationMode | string | null
  scope_label?: string | null
  shift_ids?: string[] | null
  shift_id?: string | null
  shift_opened_at?: IsoDateTime | null
  shift_closed_at?: IsoDateTime | null
  shift_staff_name?: string | null
  excluded_below_package_count?: number
  critical_count?: number
  soon_count?: number
  total_estimated_cost?: number
  items?: RestockRecommendationItemDto[] | null
  recommendations?: RestockRecommendationItemDto[] | null
}

export type RestockRecommendationItemView = {
  rawMaterialId: string
  name: string
  sku: string | null
  unit: string
  packageUnit: string
  quantityPerPackage: number
  deductedBaseUnits: number
  soldBaseUnits: number
  wastedBaseUnits: number
  returnedBaseUnits: number
  deductedPackages: number
  remainderLooseUnits: number
  recommendedPackages: number
  currentStock: number
  currentPackageStock: number
  currentLooseStock: number
  costPerUnitMinor: number
  costPerPackageMinor: number
  estimatedTotalCostMinor: number
  lastRestockAt: IsoDateTime | null
  lastSupplierName: string | null
  avgDailyUsage: number
  estimatedDaysLeft: number | null
  urgency: RestockUrgency
}

export type RestockRecommendationsView = {
  outletId: string | null
  outletName: string | null
  businessName: string | null
  mode: RestockRecommendationMode
  scopeLabel: string | null
  shiftIds: string[]
  shiftId: string | null
  shiftOpenedAt: IsoDateTime | null
  shiftClosedAt: IsoDateTime | null
  shiftStaffName: string | null
  excludedBelowPackageCount: number
  criticalCount: number
  soonCount: number
  totalEstimatedCostMinor: number
  items: RestockRecommendationItemView[]
}

export type RestockRecommendationsParams = {
  mode?: RestockRecommendationMode
  shiftId?: string | null
  startDate?: string
  endDate?: string
}

function normalizeUrgency(raw: string | null | undefined): RestockUrgency {
  if (raw === 'CRITICAL' || raw === 'SOON') return raw
  return 'NORMAL'
}

function normalizeMode(raw: string | null | undefined): RestockRecommendationMode {
  return raw === 'shift' ? 'shift' : 'since_last_restock'
}

export async function getRestockRecommendations(
  outletId: OutletId,
  params?: RestockRecommendationsParams,
): Promise<RestockRecommendationsView> {
  const sp = new URLSearchParams()
  if (params?.mode) {
    sp.set('mode', params.mode)
  }
  if (params?.shiftId) {
    sp.set('shift_id', params.shiftId)
  } else if (params?.startDate && params?.endDate) {
    sp.set('start_date', params.startDate)
    sp.set('end_date', params.endDate)
  }
  const qs = sp.toString() ? `?${sp.toString()}` : ''

  const dto = await adminRequest<RestockRecommendationsDto | null>(
    `/v1/business/outlets/${outletId}/restock-recommendations${qs}`,
  )

  const rawItems = dto?.items ?? dto?.recommendations ?? []
  const items: RestockRecommendationItemView[] = rawItems.map((item) => {
    const qpp =
      item.quantity_per_package != null && item.quantity_per_package > 0
        ? item.quantity_per_package
        : 1
    const packageUnit = item.package_unit || item.unit
    const deductedBaseUnits = item.deducted_base_units ?? item.deducted_quantity ?? 0
    const soldBaseUnits = item.sold_base_units ?? deductedBaseUnits
    const wastedBaseUnits = item.wasted_base_units ?? 0
    const returnedBaseUnits = item.returned_base_units ?? 0
    const deductedPackages = item.deducted_packages ?? (qpp > 0 ? deductedBaseUnits / qpp : 0)
    const remainderLooseUnits = item.remainder_loose_units ?? 0
    const currentPackageStock = item.current_package_stock ?? 0
    const currentLooseStock = item.current_loose_stock ?? 0
    const currentStock =
      item.current_package_stock != null || item.current_loose_stock != null
        ? currentPackageStock * qpp + currentLooseStock
        : (item.current_stock ?? 0)
    const costPerUnitMinor = toMinor(item.cost_per_unit ?? 0)
    const rawPkgCost = item.estimated_package_cost ?? item.cost_per_package
    const costPerPackageMinor =
      rawPkgCost != null ? toMinor(rawPkgCost) : Math.round(costPerUnitMinor * qpp)
    const estimatedTotalCostMinor =
      item.estimated_total_cost != null
        ? toMinor(item.estimated_total_cost)
        : Math.round(item.recommended_packages * costPerPackageMinor)

    return {
      rawMaterialId: item.raw_material_id,
      name: item.raw_material_name ?? item.name ?? '',
      sku: item.sku ?? null,
      unit: item.unit,
      packageUnit,
      quantityPerPackage: qpp,
      deductedBaseUnits,
      soldBaseUnits,
      wastedBaseUnits,
      returnedBaseUnits,
      deductedPackages,
      remainderLooseUnits,
      recommendedPackages: item.recommended_packages,
      currentStock,
      currentPackageStock,
      currentLooseStock,
      costPerUnitMinor,
      costPerPackageMinor,
      estimatedTotalCostMinor,
      lastRestockAt: item.last_restock_at ?? null,
      lastSupplierName: item.last_supplier_name?.trim() || null,
      avgDailyUsage: item.avg_daily_usage ?? 0,
      estimatedDaysLeft: item.estimated_days_left ?? null,
      urgency: normalizeUrgency(item.urgency),
    }
  })

  const totalEstimatedCostMinor =
    dto?.total_estimated_cost != null
      ? toMinor(dto.total_estimated_cost)
      : items.reduce((sum, item) => sum + item.estimatedTotalCostMinor, 0)

  const shiftIds = dto?.shift_ids ?? (dto?.shift_id ? [dto.shift_id] : [])
  const criticalCount =
    dto?.critical_count ?? items.filter((item) => item.urgency === 'CRITICAL').length
  const soonCount =
    dto?.soon_count ?? items.filter((item) => item.urgency === 'SOON').length

  return {
    outletId: dto?.outlet_id ?? outletId,
    outletName: dto?.outlet_name ?? null,
    businessName: dto?.business_name ?? null,
    mode: normalizeMode(dto?.mode),
    scopeLabel: dto?.scope_label ?? null,
    shiftIds,
    shiftId: dto?.shift_ids?.[0] ?? dto?.shift_id ?? null,
    shiftOpenedAt: dto?.shift_opened_at ?? null,
    shiftClosedAt: dto?.shift_closed_at ?? null,
    shiftStaffName: dto?.shift_staff_name ?? null,
    excludedBelowPackageCount: dto?.excluded_below_package_count ?? 0,
    criticalCount,
    soonCount,
    totalEstimatedCostMinor,
    items,
  }
}
