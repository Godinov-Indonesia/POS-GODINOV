/**
 * Endpoint outlet — docs/03 §3.
 *
 * ⚠️ Tidak ada `PUT` maupun `DELETE`. Nama dan alamat outlet **tidak dapat
 * diubah** setelah dibuat; UI wajib menyembunyikan aksi tersebut ([05 §3.5]).
 */

import { adminRequest, adminRequestList } from '@/lib/api/admin-client'
import type {
  CreateOutletRequest,
  CreateOutletTableRequest,
  Outlet,
  OutletTable,
  OutletTablesResponse,
  UpdateOutletTableRequest,
} from '@/lib/types/api'

export const listOutlets = async (): Promise<Outlet[]> => {
  const data = await adminRequestList<Outlet>('/v1/business/outlets')
  return data.map((o) => ({
    ...o,
    serial_tenant: o.serial_tenant || o.serial_outlet || '',
    serial_outlet: o.serial_outlet || o.serial_tenant || '',
  }))
}

export const createOutlet = async (body: CreateOutletRequest): Promise<Outlet> => {
  const o = await adminRequest<Outlet>('/v1/business/outlets', {
    method: 'POST',
    body: JSON.stringify(body),
  })
  return {
    ...o,
    serial_tenant: o.serial_tenant || o.serial_outlet || '',
    serial_outlet: o.serial_outlet || o.serial_tenant || '',
  }
}

export const getOutletTables = async (outletId: string): Promise<OutletTablesResponse> => {
  const res = await adminRequest<OutletTablesResponse>(`/v1/business/outlets/${outletId}/tables`)
  return {
    ...res,
    tables: res.tables ?? [],
  }
}

export const updateOutletMenuSettings = (
  outletId: string,
  allowPayAtCounter: boolean,
): Promise<Outlet> =>
  adminRequest<Outlet>(`/v1/business/outlets/${outletId}/menu-settings`, {
    method: 'PATCH',
    body: JSON.stringify({ menu_pay_at_counter_enabled: allowPayAtCounter }),
  })

export const createOutletTables = (
  outletId: string,
  body: CreateOutletTableRequest,
): Promise<OutletTable[]> =>
  adminRequestList<OutletTable>(`/v1/business/outlets/${outletId}/tables`, {
    method: 'POST',
    body: JSON.stringify(body),
  })

export const updateOutletTable = (
  outletId: string,
  tableId: string,
  body: UpdateOutletTableRequest,
): Promise<OutletTable> =>
  adminRequest<OutletTable>(`/v1/business/outlets/${outletId}/tables/${tableId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })

export const deleteOutletTable = (outletId: string, tableId: string): Promise<null> =>
  adminRequest<null>(`/v1/business/outlets/${outletId}/tables/${tableId}`, {
    method: 'DELETE',
  })
