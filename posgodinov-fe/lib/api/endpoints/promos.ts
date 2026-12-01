import { adminRequest, adminRequestList, adminRequestPaginated, type PaginatedResult } from '@/lib/api/admin-client'
import { toMajor, toMinor } from '@/lib/money'
import type {
  CreatePackageRequest,
  CreatePromoRequest,
  PackageFilterParams,
  PackageStatus,
  PromoDto,
  PromoFilterParams,
  PromoPackageDto,
  PromoRevisionDto,
  PromoRewardDto,
  PromoRuleCodeDto,
  PromoRuleDto,
  PromoType,
  UpdatePackageRequest,
  UpdatePromoRequest,
} from '@/lib/types/api'
import type { PromoPackageView, PromoView } from '@/lib/types/domain'

function buildQueryString(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      qs.set(key, String(value))
    }
  }
  const str = qs.toString()
  return str ? `?${str}` : ''
}

function normalizeClockTime(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const match = trimmed.match(/^(\d{2}:\d{2})/)
  return match ? match[1] : trimmed.slice(0, 5)
}

function convertRewardToMinor(reward: PromoRewardDto): PromoRewardDto {
  if (reward.type === 'PERCENT' || reward.type === 'FREE') return reward
  return { ...reward, value: toMinor(reward.value) }
}

function convertRewardToMajor(reward: PromoRewardDto): PromoRewardDto {
  if (reward.type === 'PERCENT' || reward.type === 'FREE') return reward
  return { ...reward, value: toMajor(reward.value) }
}

function convertRuleBoundary(type: PromoType, rule: PromoRuleDto, toWire: boolean): PromoRuleDto {
  if (type === 'CODE') {
    const r = rule as PromoRuleCodeDto
    const fn = toWire ? toMajor : toMinor
    const maxDisc =
      toWire && (r.discount_type === 'AMOUNT' || r.max_discount == null || r.max_discount <= 0)
        ? null
        : r.max_discount != null
          ? fn(r.max_discount)
          : null
    const minPurch =
      toWire && (r.min_purchase == null || r.min_purchase <= 0)
        ? null
        : r.min_purchase != null
          ? fn(r.min_purchase)
          : null
    return {
      ...r,
      value: r.discount_type === 'AMOUNT' ? fn(r.value) : r.value,
      max_discount: maxDisc,
      min_purchase: minPurch,
    }
  }
  const conv = toWire ? convertRewardToMajor : convertRewardToMinor
  if ('reward' in rule) {
    return { ...rule, reward: conv(rule.reward) }
  }
  return rule
}

export function toPromoView(dto: PromoDto): PromoView {
  return {
    id: dto.id,
    name: dto.name,
    type: dto.type,
    code: dto.code ?? null,
    rule: convertRuleBoundary(dto.type, dto.rule, false),
    priority: dto.priority,
    max_applications: dto.max_applications ?? null,
    quota: dto.quota ?? null,
    used_count: dto.used_count,
    start_at: dto.start_at,
    end_at: dto.end_at ?? null,
    active_days: dto.active_days,
    start_time: normalizeClockTime(dto.start_time),
    end_time: normalizeClockTime(dto.end_time),
    status: dto.status,
    all_outlets: dto.all_outlets,
    outlet_ids: (dto.outlets ?? []).map((o) => o.outlet_id),
    products: dto.products ?? [],
    current_revision: dto.current_revision,
    created_at: dto.created_at,
    updated_at: dto.updated_at,
  }
}

export function toPackageView(dto: PromoPackageDto): PromoPackageView {
  return {
    id: dto.id,
    name: dto.name,
    price_minor: toMinor(dto.price),
    image_url: dto.image_url ?? null,
    category_id: dto.category_id ?? null,
    start_at: dto.start_at,
    end_at: dto.end_at ?? null,
    active_days: dto.active_days,
    start_time: normalizeClockTime(dto.start_time),
    end_time: normalizeClockTime(dto.end_time),
    status: dto.status,
    all_outlets: dto.all_outlets,
    outlet_ids: (dto.outlets ?? []).map((o) => o.outlet_id),
    items: (dto.items ?? []).map((i) => ({ id: i.id, product_id: i.product_id, qty: i.qty })),
    current_revision: dto.current_revision,
    created_at: dto.created_at,
    updated_at: dto.updated_at,
  }
}

export async function listPromos(filter: PromoFilterParams = {}): Promise<PaginatedResult<PromoView>> {
  const qs = buildQueryString({
    outlet_id: filter.outlet_id,
    status: filter.status,
    type: filter.type,
    search: filter.search,
    limit: filter.limit,
    offset: filter.offset,
  })
  const res = await adminRequestPaginated<PromoDto>(`/v1/business/promos${qs}`)
  return { ...res, items: res.items.map(toPromoView) }
}

export async function getPromo(id: string): Promise<PromoView> {
  const dto = await adminRequest<PromoDto>(`/v1/business/promos/${id}`)
  return toPromoView(dto)
}

export async function createPromo(input: CreatePromoRequest): Promise<PromoView> {
  const wire: CreatePromoRequest = {
    ...input,
    rule: convertRuleBoundary(input.type, input.rule, true),
    max_applications:
      input.max_applications != null && input.max_applications >= 1 ? input.max_applications : null,
    quota: input.quota != null && input.quota >= 1 ? input.quota : null,
    start_time: normalizeClockTime(input.start_time),
    end_time: normalizeClockTime(input.end_time),
    products: input.type === 'CODE' ? [] : input.products,
  }
  const dto = await adminRequest<PromoDto>('/v1/business/promos', {
    method: 'POST',
    body: JSON.stringify(wire),
  })
  return toPromoView(dto)
}

export async function updatePromo(
  id: string,
  type: PromoType,
  input: UpdatePromoRequest,
): Promise<PromoView> {
  const wire: UpdatePromoRequest = {
    ...input,
    rule: convertRuleBoundary(type, input.rule, true),
    max_applications:
      input.max_applications != null && input.max_applications >= 1 ? input.max_applications : null,
    quota: input.quota != null && input.quota >= 1 ? input.quota : null,
    start_time: normalizeClockTime(input.start_time),
    end_time: normalizeClockTime(input.end_time),
    products: type === 'CODE' ? [] : input.products,
  }
  const dto = await adminRequest<PromoDto>(`/v1/business/promos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(wire),
  })
  return toPromoView(dto)
}

export async function deletePromo(id: string): Promise<void> {
  await adminRequest<null>(`/v1/business/promos/${id}`, { method: 'DELETE' })
}

export async function updatePromoStatus(id: string, status: 'ACTIVE' | 'INACTIVE'): Promise<PromoView> {
  const dto = await adminRequest<PromoDto>(`/v1/business/promos/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
  return toPromoView(dto)
}

export function listPromoRevisions(id: string): Promise<PromoRevisionDto[]> {
  return adminRequestList<PromoRevisionDto>(`/v1/business/promos/${id}/revisions`)
}

export async function listPackages(
  filter: PackageFilterParams = {},
): Promise<PaginatedResult<PromoPackageView>> {
  const qs = buildQueryString({
    outlet_id: filter.outlet_id,
    status: filter.status,
    search: filter.search,
    limit: filter.limit,
    offset: filter.offset,
  })
  const res = await adminRequestPaginated<PromoPackageDto>(`/v1/business/promo-packages${qs}`)
  return { ...res, items: res.items.map(toPackageView) }
}

export async function getPackage(id: string): Promise<PromoPackageView> {
  const dto = await adminRequest<PromoPackageDto>(`/v1/business/promo-packages/${id}`)
  return toPackageView(dto)
}

export async function createPackage(
  input: Omit<CreatePackageRequest, 'price'> & { price_minor: number },
): Promise<PromoPackageView> {
  const { price_minor, ...rest } = input
  const wire: CreatePackageRequest = {
    ...rest,
    price: toMajor(price_minor),
    start_time: normalizeClockTime(rest.start_time),
    end_time: normalizeClockTime(rest.end_time),
  }
  const dto = await adminRequest<PromoPackageDto>('/v1/business/promo-packages', {
    method: 'POST',
    body: JSON.stringify(wire),
  })
  return toPackageView(dto)
}

export async function updatePackage(
  id: string,
  input: Omit<UpdatePackageRequest, 'price'> & { price_minor: number },
): Promise<PromoPackageView> {
  const { price_minor, ...rest } = input
  const wire: UpdatePackageRequest = {
    ...rest,
    price: toMajor(price_minor),
    start_time: normalizeClockTime(rest.start_time),
    end_time: normalizeClockTime(rest.end_time),
  }
  const dto = await adminRequest<PromoPackageDto>(`/v1/business/promo-packages/${id}`, {
    method: 'PUT',
    body: JSON.stringify(wire),
  })
  return toPackageView(dto)
}

export async function deletePackage(id: string): Promise<void> {
  await adminRequest<null>(`/v1/business/promo-packages/${id}`, { method: 'DELETE' })
}

export async function updatePackageStatus(id: string, status: PackageStatus): Promise<PromoPackageView> {
  const dto = await adminRequest<PromoPackageDto>(`/v1/business/promo-packages/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
  return toPackageView(dto)
}

export function listPackageRevisions(id: string): Promise<PromoRevisionDto[]> {
  return adminRequestList<PromoRevisionDto>(`/v1/business/promo-packages/${id}/revisions`)
}
