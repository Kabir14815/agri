import { Link } from 'react-router-dom'
import { useLiveDashboard } from '../../hooks/useLiveDashboard.js'
import { formatInr } from '../../utils/format.js'

function ProgressBar({ percent }) {
  return (
    <div className="mlm-progress">
      <div className="mlm-progress-fill" style={{ width: `${Math.min(100, percent)}%` }} />
    </div>
  )
}

export default function DashboardIncomes() {
  const { data, loading, error, refresh } = useLiveDashboard()

  if (loading && !data) return <div className="mlm-loading">Loading incomes…</div>
  if (error && !data) {
    return (
      <div className="mlm-loading">
        <p className="form-message error">{error}</p>
        <button type="button" className="btn btn-primary" onClick={refresh}>Retry</button>
      </div>
    )
  }
  if (!data) return <div className="mlm-loading">Loading incomes…</div>

  return (
    <>
      <h2 className="mlm-page-title">Incomes</h2>
      <div className="mlm-card mlm-card-today" style={{ marginBottom: 20 }}>
        <small>Lifetime earnings</small>
        <h2>{formatInr(data.total_earning, 2)}</h2>
      </div>

      <h3 className="mlm-section-label">Income summary</h3>
      <div className="mlm-income-list">
        {data.incomes?.map((inc) => (
          <div key={inc.key} className="mlm-income-row">
            <div>
              <strong>{inc.label}</strong>
              <ProgressBar percent={inc.percent} />
            </div>
            <span>{formatInr(inc.value, 2)}</span>
          </div>
        ))}
      </div>

      {data.investment?.principal > 0 && (
        <>
          <h3 className="mlm-section-label" style={{ marginTop: 28 }}>
            Rental income (10% monthly, 2% TDS on rental income)
          </h3>
          <div className="mlm-grid" style={{ marginBottom: 20 }}>
            <article className="mlm-card">
              <small>Invested amount</small>
              <h2>{formatInr(data.investment.principal, 2)}</h2>
            </article>
            <article className="mlm-card">
              <small>Daily net credit</small>
              <h2>{formatInr(data.investment.daily_net, 2)}</h2>
            </article>
            <article className="mlm-card">
              <small>After TDS (before crop penalty) / month</small>
              <h2>
                {formatInr(
                  data.daily_log?.income_after_tds_before_penalty ?? data.investment.monthly_net,
                  2,
                )}
              </h2>
            </article>
            <article className="mlm-card">
              <small>Lifetime after TDS</small>
              <h2>
                {formatInr(
                  (() => {
                    const afterTds = Number(
                      data.daily_log?.income_after_tds_before_penalty ??
                        data.investment.monthly_net ??
                        0,
                    )
                    const dailyNet = Number(data.investment.daily_net || 0)
                    const missedDays = Number(
                      data.daily_log?.missed_days_projected ??
                        data.daily_log?.missed_days_this_month ??
                        0,
                    )
                    const deduction = Math.min(Math.max(0, missedDays) * dailyNet, afterTds)
                    return Math.max(0, afterTds - deduction)
                  })(),
                  2,
                )}
              </h2>
            </article>
            <article className="mlm-card">
              <small>Total rental income credited</small>
              <h2>{formatInr(data.investment.total_interest_net, 2)}</h2>
              {data.investment.interest_cap_net > 0 && (
                <p className="mlm-hint" style={{ marginTop: 8, marginBottom: 0 }}>
                  Cap: {formatInr(data.investment.interest_cap_net, 2)} (10× investment)
                  {data.investment.interest_cap_reached
                    ? ' — limit reached'
                    : ` · ${formatInr(data.investment.interest_remaining_net, 2)} remaining`}
                </p>
              )}
            </article>
            <article className="mlm-card">
              <small>Total TDS deducted (2%)</small>
              <h2>{formatInr(data.investment.total_tds, 2)}</h2>
            </article>
            <article className="mlm-card mlm-card-warn">
              <small>Rental income cut today (no photo)</small>
              <h2>{formatInr(data.investment.penalty_today || 0, 2)}</h2>
            </article>
            <article className="mlm-card mlm-card-warn">
              <small>Total rental income lost (missed photos)</small>
              <h2>{formatInr(data.investment.penalty_total || 0, 2)}</h2>
            </article>
            <article className="mlm-card">
              <small>Missed upload days</small>
              <h2>{data.investment.missed_days_total || 0}</h2>
            </article>
          </div>
          {data.investment.interest_display_unlocked === false && (
            <p className="form-message" style={{ marginBottom: 16 }}>
              Rental income starts 24 hours after approval and will appear here after{' '}
              {data.investment.interest_display_unlock_at
                ? new Date(data.investment.interest_display_unlock_at).toLocaleString()
                : '48 hours'}
              .
            </p>
          )}
          <p className="mlm-hint">
            Rental income is calculated daily (10% ÷ 30 days per month), up to 10× your invested
            amount. It starts 24 hours after package approval and is shown / credited only after
            48 hours (once the first earning day ends). 2% TDS is deducted from each day&apos;s
            gross rental income before crediting your income wallet. Upload a daily crop photo on{' '}
            <Link to="/dashboard/daily-log">Daily Crop Log</Link> — missing a day cuts that
            day&apos;s rental income only.
          </p>
        </>
      )}

      <h3 className="mlm-section-label" style={{ marginTop: 28 }}>Today&apos;s income</h3>
      <ul className="mlm-today-list">
        {data.today_incomes?.map((t) => (
          <li key={t.label}>
            <span>{t.label}</span>
            <strong>{formatInr(t.value, 2)}</strong>
          </li>
        ))}
      </ul>

      {data.earning_limits && (
        <>
          <h3 className="mlm-section-label" style={{ marginTop: 28 }}>Earning limits</h3>
          <div className="mlm-grid">
            <article className="mlm-card">
              <small>Lifetime earning cap</small>
              <h2>{formatInr(data.earning_limits.total, 0)}</h2>
              <p className="mlm-hint" style={{ marginTop: 4, marginBottom: 0 }}>10× your invested amount</p>
            </article>
            <article className="mlm-card mlm-card-green">
              <small>Remaining to earn</small>
              <h2>{formatInr(data.earning_limits.used, 0)}</h2>
            </article>
            <article className="mlm-card">
              <small>Credited to wallet</small>
              <h2>{formatInr(data.earning_limits.pending, 0)}</h2>
            </article>
            {data.earning_limits.cross > 0 && (
              <article className="mlm-card mlm-card-warn">
                <small>Cap exceeded (not credited)</small>
                <h2>{formatInr(data.earning_limits.cross, 0)}</h2>
              </article>
            )}
          </div>
        </>
      )}
    </>
  )
}
