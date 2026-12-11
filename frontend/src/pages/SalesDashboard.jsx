import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { formatPrice } from '../format.js'

const PERIODS = [
  { value: 'DAY', label: 'Daily' },
  { value: 'MONTH', label: 'Monthly' },
  { value: 'YEAR', label: 'Yearly' },
]

const BUSINESS_ZONE = 'Asia/Yangon'

function dateValue(year, month, day) {
  const monthValue = String(month).padStart(2, '0')
  const dayValue = String(day).padStart(2, '0')
  return `${year}-${monthValue}-${dayValue}`
}

function businessDateValue(date) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: BUSINESS_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type) => parts.find((value) => value.type === type)?.value
  const year = part('year')
  const month = part('month')
  const day = part('day')
  return `${year}-${month}-${day}`
}

function utcDateValue(date) {
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  const day = date.getUTCDate()
  return dateValue(year, month, day)
}

function reportDateLabel(period, date) {
  if (period === 'YEAR') return date.slice(0, 4)
  const parsed = new Date(`${period === 'MONTH' ? `${date.slice(0, 7)}-01` : date}T12:00:00Z`)
  return parsed.toLocaleDateString(undefined, period === 'MONTH'
    ? { month: 'long', year: 'numeric', timeZone: BUSINESS_ZONE }
    : { day: 'numeric', month: 'long', year: 'numeric', timeZone: BUSINESS_ZONE })
}

export default function SalesDashboard() {
  const today = businessDateValue(new Date())
  const [period, setPeriod] = useState('DAY')
  const [selectedDate, setSelectedDate] = useState(today)
  const [refreshKey, setRefreshKey] = useState(0)
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const periodValue = period === 'DAY' ? selectedDate
    : period === 'MONTH' ? selectedDate.slice(0, 7)
      : selectedDate.slice(0, 4)
  const inputValue = periodValue

  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    api(`/admin/reports/sales?period=${period}&date=${encodeURIComponent(periodValue)}`)
      .then((data) => {
        if (current) setReport(data)
      })
      .catch((loadError) => {
        if (!current) return
        setReport(null)
        setError(loadError.message)
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [period, periodValue, refreshKey])

  const changeDate = (value) => {
    if (!value) return
    setSelectedDate(period === 'DAY' ? value
      : period === 'MONTH' ? `${value}-01`
        : `${value}-01-01`)
  }

  const movePeriod = (direction) => {
    const date = new Date(`${selectedDate}T12:00:00Z`)
    if (period === 'DAY') date.setUTCDate(date.getUTCDate() + direction)
    else if (period === 'MONTH') date.setUTCMonth(date.getUTCMonth() + direction)
    else date.setUTCFullYear(date.getUTCFullYear() + direction)
    setSelectedDate(utcDateValue(date))
  }

  const isCurrentPeriod = period === 'DAY' ? selectedDate === today
    : period === 'MONTH' ? selectedDate.slice(0, 7) === today.slice(0, 7)
      : selectedDate.slice(0, 4) === today.slice(0, 4)
  const cashPercent = report?.totalRevenue ? Number(report.cashRevenue) / Number(report.totalRevenue) * 100 : 0
  const kpayPercent = report?.totalRevenue ? Number(report.kpayRevenue) / Number(report.totalRevenue) * 100 : 0

  return (
    <main className="container sales-dashboard">
      <header className="page-intro sales-intro">
        <div>
          <span className="eyebrow">SUPERADMIN · BUSINESS INSIGHTS</span>
          <h1>Sales dashboard</h1>
          <p className="muted">Track paid orders, item sales, and income by payment method.</p>
        </div>
        <span className="sales-zone">Business time · Asia/Yangon</span>
      </header>

      <section className="card sales-controls" aria-label="Sales report period">
        <div className="tabs sales-period-tabs" role="group" aria-label="Choose report period">
          {PERIODS.map((item) => (
            <button type="button" key={item.value} className={period === item.value ? 'active' : ''}
              aria-pressed={period === item.value}
              onClick={() => setPeriod(item.value)}>{item.label}</button>
          ))}
        </div>
        <div className="sales-date-controls">
          <button type="button" className="btn btn-secondary sales-arrow" aria-label="Previous period"
            onClick={() => movePeriod(-1)}>←</button>
          <label className="sales-date-field">
            <span className="sr-only">Select report date</span>
            <input type={period === 'DAY' ? 'date' : period === 'MONTH' ? 'month' : 'number'}
              value={inputValue} min={period === 'YEAR' ? '2000' : undefined}
              max={period === 'DAY' ? today : period === 'MONTH' ? today.slice(0, 7) : today.slice(0, 4)}
              onChange={(event) => changeDate(event.target.value)} />
          </label>
          <button type="button" className="btn btn-secondary sales-arrow" aria-label="Next period"
            disabled={isCurrentPeriod} onClick={() => movePeriod(1)}>→</button>
          <strong className="sales-period-label">{reportDateLabel(period, selectedDate)}</strong>
        </div>
      </section>

      {error && <div className="alert alert-error">{error} <button type="button" className="link" onClick={() => setRefreshKey((key) => key + 1)}>Retry</button></div>}
      {loading ? (
        <div className="card sales-loading"><div className="spinner" /></div>
      ) : report && (
        <>
          <section className="stats stats-4 sales-stats" aria-label="Sales totals">
            <div className="stat sales-stat-total"><span>{formatPrice(report.totalRevenue)}</span>Paid revenue</div>
            <div className="stat"><span>{formatPrice(report.cashRevenue)}</span>Cash received</div>
            <div className="stat"><span>{formatPrice(report.kpayRevenue)}</span>KPay received</div>
            <div className="stat"><span>{report.unitsSold.toLocaleString()}</span>Items sold</div>
          </section>

          <section className="sales-overview-grid">
            <article className="card sales-payment-card">
              <div className="sales-section-heading">
                <div>
                  <span className="eyebrow">COLLECTION MIX</span>
                  <h2>Payment breakdown</h2>
                </div>
                <span className="muted small">{report.paidOrders.toLocaleString()} paid orders</span>
              </div>
              <div className="sales-payment-bar" role="img"
                aria-label={`Cash ${cashPercent.toFixed(0)} percent, KPay ${kpayPercent.toFixed(0)} percent`}>
                <span className="cash-share" style={{ width: `${cashPercent}%` }} />
                <span className="kpay-share" style={{ width: `${kpayPercent}%` }} />
              </div>
              <div className="sales-payment-legend">
                <div>
                  <span className="sales-legend-label"><i className="cash-dot" /> Cash</span>
                  <strong>{formatPrice(report.cashRevenue)}</strong>
                  <span className="muted small">{cashPercent.toFixed(1)}% of paid revenue</span>
                </div>
                <div>
                  <span className="sales-legend-label"><i className="kpay-dot" /> KPay</span>
                  <strong>{formatPrice(report.kpayRevenue)}</strong>
                  <span className="muted small">{kpayPercent.toFixed(1)}% of paid revenue</span>
                </div>
              </div>
            </article>
            <article className="sales-period-card">
              <span className="eyebrow">REPORTING WINDOW</span>
              <strong>{reportDateLabel(period, selectedDate)}</strong>
              <span className="muted small">{report.startDate} – {report.endDate}</span>
              <span className="sales-zone-note">Income is counted when an order is marked paid.</span>
            </article>
          </section>

          <section className="card sales-items-card">
            <div className="sales-section-heading">
              <div>
                <span className="eyebrow">MENU PERFORMANCE</span>
                <h2>Items sold</h2>
              </div>
              <span className="muted small">{report.items.length} menu items</span>
            </div>
            {report.items.length === 0 ? (
              <p className="empty muted sales-empty">No paid sales in this period.</p>
            ) : (
              <div className="table-wrap">
                <table className="sales-table">
                  <thead>
                    <tr>
                      <th scope="col">Item</th>
                      <th scope="col">Units</th>
                      <th scope="col">Revenue</th>
                      <th scope="col">Cash units / amount</th>
                      <th scope="col">KPay units / amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.items.map((item) => (
                      <tr key={`${item.menuItemId}-${item.name}`}>
                        <td><strong>{item.name}</strong></td>
                        <td>{item.unitsSold.toLocaleString()}</td>
                        <td><strong>{formatPrice(item.revenue)}</strong></td>
                        <td>{item.cashUnits.toLocaleString()} · {formatPrice(item.cashRevenue)}</td>
                        <td>{item.kpayUnits.toLocaleString()} · {formatPrice(item.kpayRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  )
}
