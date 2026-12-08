export const money = (n: number | null | undefined) => `${Math.round(Number(n ?? 0)).toLocaleString('en-US')}₫`

const TZ = 'Asia/Ho_Chi_Minh'
export const fmtDate = (s: string | Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(s))
export const fmtDateTime = (s: string | Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(s))

/** 수량 표시: 0.5 → "0.5", 2 → "2" */
export const qtyStr = (q: number) => String(Number(q))

/** "10kg" × 2 → "20kg", "5000ea" × 1 → "5,000ea". 계산 불가 단위는 null */
export function unitTotal(unit: string, qty: number): string | null {
  const m = unit.trim().match(/^([\d.]+)\s*(kg|g|ml|l|ea)$/i)
  if (!m) return null
  const v = Math.round(parseFloat(m[1]) * qty * 1000) / 1000
  return `${v.toLocaleString('en-US')}${m[2]}`
}

/** 베트남 시간 기준 날짜 범위의 시작 (ISO) */
export function vnDayStart(yyyyMmDd: string) {
  return new Date(`${yyyyMmDd}T00:00:00+07:00`).toISOString()
}
export const todayVN = () => fmtDate(new Date())
export function addDays(yyyyMmDd: string, days: number) {
  const d = new Date(`${yyyyMmDd}T12:00:00+07:00`)
  d.setUTCDate(d.getUTCDate() + days)
  return fmtDate(d)
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
