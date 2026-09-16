import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  FiCopy,
  FiUserPlus,
  FiShare2,
  FiBarChart2,
  FiPhone,
  FiMapPin,
  FiCamera,
  FiAlertTriangle,
  FiRefreshCw,
  FiCalendar,
} from 'react-icons/fi'
import { useLiveDashboard } from '../../hooks/useLiveDashboard.js'
import { formatInr, formatInrPlain } from '../../utils/format.js'
import { BRAND } from '../../constants/brand.js'

function ProgressBar({ percent, color = '#22c55e' }) {
  return (
    <div className="mlm-progress">
      <div className="mlm-progress-fill" style={{ width: `${Math.min(100, percent)}%`, background: color }} />
    </div>
  )
}

function QuarterlyChart({ data }) {
  const max = Math.max(...data, 1)
  const labels = ['Q1', 'Q2', 'Q3', 'Q4']
  const hasData = data.some((v) => v > 0)
  return (
    <div className="mlm-bar-chart">
      {data.map((v, i) => (
        <div key={labels[i]} className="mlm-bar-col">
          <div
            className="mlm-bar"
            style={{ height: hasData ? `${Math.max(4, (v / max) * 100)}%` : '4%' }}
            title={formatInr(v)}
          />
          <small style={{ fontSize: 9 }}>{labels[i]}</small>
          {v > 0 && (
            <small style={{ fontSize: 8, opacity: 0.7 }}>
              {v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(0)}
            </small>
          )}
        </div>
      ))}
    </div>
  )
}

// earning_limits from backend:
//   total   = lifetime earning cap (e.g. 10× investment)
//   pending = money currently sitting in income wallet (earned, not yet withdrawn)
//   cross   = amount that exceeded the cap (capped out)
//   used    = remaining capacity still available to earn = total − pending − cross
function DonutChart({ total, pending, cross, used: usedFromBackend }) {
  const remaining = usedFromBackend != null
    ? Math.max(0, usedFromBackend)
    : Math.max(0, (total || 0) - (pending || 0) - (cross || 0))
  const sum = Math.max(total || 0, remaining + (pending || 0) + (cross || 0), 1)

  const remainPct = Math.min(100, (remaining / sum) * 100)
  const pendingPct = Math.min(100 - remainPct, ((pending || 0) / sum) * 100)
  const crossPct   = Math.min(100 - remainPct - pendingPct, ((cross || 0) / sum) * 100)
  const emptyPct   = Math.max(0, 100 - remainPct - pendingPct - crossPct)

  const grad = [
    `#22c55e 0% ${remainPct}%`,
    `#f97316 ${remainPct}% ${remainPct + pendingPct}%`,
    `#ef4444 ${remainPct + pendingPct}% ${remainPct + pendingPct + crossPct}%`,
    `#334155 ${remainPct + pendingPct + crossPct}% 100%`,
  ].join(', ')

  return (
    <div className="mlm-donut-wrap">
      <div className="mlm-donut" style={{ background: `conic-gradient(${grad})` }} />
      <ul className="mlm-donut-legend">
        <li>
          <span className="dot" style={{ background: '#22c55e' }} />
          Available to earn &nbsp;<strong>{formatInr(remaining, 0)}</strong>
        </li>
        <li>
          <span className="dot orange" />
          In wallet (pending) &nbsp;<strong>{formatInr(pending || 0, 0)}</strong>
        </li>
        <li>
          <span className="dot red" />
          Capped / exceeded &nbsp;<strong>{formatInr(cross || 0, 0)}</strong>
        </li>
        <li style={{ opacity: 0.55 }}>
          <span className="dot" style={{ background: '#334155' }} />
          Total limit &nbsp;<strong>{formatInr(total || 0, 0)}</strong>
        </li>
      </ul>
    </div>
  )
}

export default function DashboardHome() {
  const { data: d, loading, error, refresh } = useLiveDashboard()
  const navigate = useNavigate()
  const [copyMsg, setCopyMsg] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const handleRefresh = () => {
    setRefreshing(true)
    refresh().finally(() => setRefreshing(false))
  }

  const copyReferral = async () => {
    if (!d?.referral_link) return
    try {
      await navigator.clipboard.writeText(d.referral_link)
      setCopyMsg('Copied!')
      setTimeout(() => setCopyMsg(''), 2000)
    } catch {
      setCopyMsg('Copy failed')
    }
  }

  const shareReferral = async () => {
    if (!d?.referral_link) return
    if (navigator.share) {
      try {
        await navigator.share({ title: `Join ${BRAND.name}`, url: d.referral_link })
      } catch {
        // user cancelled or share unsupported — silently ignore
      }
    } else {
      await copyReferral()
    }
  }

  if (loading && !d) {
    return <div className="mlm-loading">Loading dashboard…</div>
  }

  if (error && !d) {
    return (
      <div className="mlm-loading">
        <p className="form-message error">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => refresh()}>
          Retry
        </button>
      </div>
    )
  }

  if (!d) {
    return <div className="mlm-loading">Loading dashboard…</div>
  }

  const limit = d.earning_limits || {}
  const dailyLog = d.daily_log || {}

  return (
    <>
      <div className="mlm-welcome" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h1>
            Welcome, {d.full_name} <span className="mlm-member-id">({d.member_id})</span>
          </h1>
          <span className="mlm-rank-badge">{d.rank}</span>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, padding: '6px 14px' }}
          onClick={handleRefresh}
          disabled={refreshing || loading}
          title="Refresh dashboard data"
        >
          <FiRefreshCw style={{ animation: (refreshing || loading) ? 'spin 1s linear infinite' : 'none' }} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <div className="mlm-summary-row">
        <div className="mlm-summary-pill">
          <span className="pill-icon">₹</span>
          <span>{formatInrPlain(d.package_amount)}</span>
        </div>
        <div className="mlm-summary-pill">
          <span className="pill-icon">₹</span>
          <span>Lifetime — {formatInrPlain(d.total_earning)}</span>
        </div>
        <div className="mlm-summary-pill">
          <FiPhone />
          <span>Contact — {d.phone || '—'}</span>
        </div>
        <div className="mlm-summary-pill">
          <FiMapPin />
          <span>Location — {d.location}</span>
        </div>
        {d.registered_at && (
          <div className="mlm-summary-pill">
            <FiCalendar />
            <span>
              Joined —{' '}
              {new Date(d.registered_at).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>
        )}
      </div>

      <div className="mlm-referral">
        <label>Copy Referral Link</label>
        <div className="mlm-referral-actions">
          <input readOnly value={d.referral_link} />
          <button type="button" onClick={copyReferral} title="Copy link">
            <FiCopy />
          </button>
          <button type="button" title="Invite a member" onClick={() => navigate('/dashboard/register-member')}>
            <FiUserPlus />
          </button>
          <button type="button" title="Share referral link" onClick={shareReferral}>
            <FiShare2 />
          </button>
        </div>
        {copyMsg && <small className="mlm-copy-msg">{copyMsg}</small>}
      </div>

      {dailyLog.requires_photo && (
        <div
          className={`mlm-alert ${dailyLog.submitted_today ? 'mlm-alert-ok' : 'mlm-alert-warn'}`}
          style={{ marginBottom: 20 }}
        >
          {dailyLog.submitted_today ? (
            <>
              <FiCamera />
              <span>
                Today&apos;s crop photo submitted · rental income protected for {dailyLog.log_date}.
              </span>
            </>
          ) : (
            <>
              <FiAlertTriangle />
              <div>
                <strong>Daily crop photo required</strong>
                <p>
                  Upload before midnight UTC or lose today&apos;s rental income (
                  {formatInr(dailyLog.penalty_at_risk_today || d.investment?.daily_net || 0, 2)}).
                  {dailyLog.photo_deduction > 0 &&
                    ` Total lost from missed photos: ${formatInr(dailyLog.photo_deduction, 2)}.`}
                </p>
                <Link to="/dashboard/daily-log" className="mlm-alert-link">
                  Upload now →
                </Link>
              </div>
            </>
          )}
        </div>
      )}

      <div className="mlm-grid">
        <article className="mlm-card mlm-card-green mlm-card-package">
          <div>
            <small>My Package</small>
            <h2>{formatInrPlain(d.package_amount)}</h2>
          </div>
          <span className="mlm-card-deco">📦</span>
        </article>

        {d.investment?.principal > 0 && (() => {
          const inv = d.investment
          const log = d.daily_log || {}
          const afterTds = Number(log.income_after_tds_before_penalty ?? inv.monthly_net ?? 0)
          const dailyNet = Number(inv.daily_net || 0)
          const missedDays = Number(log.missed_days_projected ?? log.missed_days_this_month ?? 0)
          // Keep deduction / net / lifetime after TDS in lockstep:
          // deduction = days × daily net, net = after TDS − deduction
          const photoDeduction = Math.min(
            Math.max(0, missedDays) * dailyNet,
            afterTds,
          )
          const projectedPayout = Math.max(0, afterTds - photoDeduction)
          const lifetimeAfterTds = projectedPayout
          const atRiskToday = log.penalty_at_risk_today ?? 0

          return (
            <article className="mlm-card mlm-payout-summary">
              <h3 className="mlm-payout-title">Month-End Payout Projection</h3>
              <p className="mlm-payout-note">
                Projected full-month payout · ₹{(inv.principal / 100000).toFixed(1)}L package at 10% p.m.
              </p>

              <div className="mlm-payout-rows">
                <div className="mlm-payout-row gross">
                  <span>Gross Earning at Month-End</span>
                  <strong>{formatInr(inv.monthly_gross, 0)}</strong>
                </div>
                <div className="mlm-payout-row tds">
                  <span>TDS (2%)</span>
                  <strong>− {formatInr(inv.monthly_tds, 0)}</strong>
                </div>
                {(inv.monthly_service_charge || 0) > 0 && (
                  <div className="mlm-payout-row service">
                    <span>Service charge (8%)</span>
                    <strong>− {formatInr(inv.monthly_service_charge, 0)}</strong>
                  </div>
                )}
                <div className="mlm-payout-row potential">
                  <span>After TDS (before crop penalty)</span>
                  <strong>{formatInr(afterTds, 0)}</strong>
                </div>
                {photoDeduction > 0 && (
                  <div className="mlm-payout-row penalty">
                    <span>
                      Deducted — missed daily photos
                      {missedDays > 0 && (
                        <em> ({missedDays} day{missedDays > 1 ? 's' : ''})</em>
                      )}
                    </span>
                    <strong>− {formatInr(photoDeduction, 0)}</strong>
                  </div>
                )}
                <div className="mlm-payout-row net">
                  <span>Net Payout</span>
                  <strong>{formatInr(projectedPayout, 0)}</strong>
                </div>
              </div>

              <div className="mlm-payout-rows" style={{ marginTop: 12 }}>
                <div className="mlm-payout-row potential">
                  <span>Lifetime after TDS</span>
                  <strong>{formatInr(lifetimeAfterTds, 0)}</strong>
                </div>
                <div className="mlm-payout-row net">
                  <span>Lifetime rental income credited</span>
                  <strong>{formatInr(inv.total_interest_net, 2)}</strong>
                </div>
              </div>

              {atRiskToday > 0 && (
                <p className="mlm-payout-alert">
                  Upload today&apos;s crop photo before midnight UTC to protect today&apos;s rental income.
                </p>
              )}
            </article>
          )
        })()}

        <article className="mlm-card mlm-card-dark">
          <div className="mlm-card-head">
            <div>
              <small>Lifetime Earnings</small>
              <h2>{formatInr(d.total_earning, 2)}</h2>
            </div>
            <button
              type="button"
              className="mlm-dl-btn"
              aria-label="View statement"
              title="View wallet statement"
              onClick={() => navigate('/dashboard/wallet/statement')}
            >
              <FiBarChart2 />
            </button>
          </div>
          <QuarterlyChart data={d.quarterly_earnings || [0, 0, 0, 0]} />
        </article>

        <article className="mlm-card mlm-card-gold mlm-card-incomes">
          <h3>Incomes</h3>
          <ul>
            {d.incomes?.map((inc) => (
              <li key={inc.key}>
                <span>{inc.label}</span>
                <strong>{formatInr(inc.value, 2)}</strong>
                <ProgressBar percent={inc.percent} color="#fbbf24" />
              </li>
            ))}
          </ul>
        </article>

        <article className="mlm-card mlm-card-level">
          <small>Levels open</small>
          <h2 className="mlm-big-num">{d.level_open}</h2>
          <p>
            of {d.referral_plan?.tree_levels || 24} max
            {d.referral_plan?.next_unlock_referrals
              ? ` · next unlock at ${d.referral_plan.next_unlock_referrals} referral${d.referral_plan.next_unlock_referrals === 1 ? '' : 's'}`
              : d.level_open >= 24
                ? ' · all levels unlocked'
                : d.subscribers_count > 0
                  ? ''
                  : ' · refer a member to unlock levels'}
          </p>
          <p>{d.subscribers_count} subscribers</p>
        </article>

        <article className="mlm-card mlm-card-wallet">
          <div>
            <small>Income Wallet</small>
            <h2>{formatInr(d.income_wallet, 2)}</h2>
            <Link to="/dashboard/wallet/statement?wallet=income" className="mlm-btn-sm light" style={{ display: 'inline-block', marginTop: 8 }}>
              View Statement
            </Link>
          </div>
          <div className="mlm-radial" style={{ '--p': d.income_wallet_progress }}>
            <span>{d.income_wallet_progress}%</span>
          </div>
        </article>

        <article className="mlm-card mlm-card-repurchase">
          <div className="mlm-card-head">
            <div>
              <small>Repurchase Wallet</small>
              <h2>{formatInr(d.repurchase_wallet, 2)}</h2>
            </div>
            <Link to="/dashboard/wallet/repurchase" className="mlm-dl-btn" aria-label="View repurchase wallet" title="View repurchase wallet">
              <FiBarChart2 />
            </Link>
          </div>
          <div className="mlm-line-chart">
            {(d.quarterly_earnings || [0, 0, 0, 0]).map((v, i) => {
              const max = Math.max(...(d.quarterly_earnings || [1]), 1)
              return <div key={i} className="mlm-line-bar" style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
            })}
          </div>
        </article>

        <article className="mlm-card mlm-card-wallets-side">
          <div className="mlm-wallet-block">
            <small>Topup Wallet</small>
            <h3>{formatInr(d.topup_wallet, 2)}</h3>
            <Link to="/dashboard/wallet/topup" className="mlm-btn-sm light" style={{ display: 'inline-block', marginTop: 8 }}>
              View Statement
            </Link>
          </div>
        </article>

        <article className="mlm-card mlm-card-limits">
          <h3>Earning Limits</h3>
          <DonutChart
            total={limit.total}
            pending={limit.pending}
            cross={limit.cross}
            used={limit.used}
          />
        </article>

        <article className="mlm-card mlm-card-today">
          <h3>Today&apos;s Incomes</h3>
          <ul>
            {d.today_incomes?.map((t) => (
              <li key={t.label}>
                <span>{t.label}</span>
                <strong>{formatInr(t.value, 4)}</strong>
                <ProgressBar percent={t.percent} color="#14b8a6" />
              </li>
            ))}
          </ul>
        </article>

        <article className="mlm-card mlm-card-business yellow">
          <small>Team Business</small>
          <h2>{formatInrPlain(d.team_business)}</h2>
          <ProgressBar
            percent={Math.min(100, d.earning_limits?.total > 0 ? Math.round((d.team_business / d.earning_limits.total) * 100) : 0)}
            color="#eab308"
          />
          <small style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>vs earning limit</small>
        </article>

        <article className="mlm-card mlm-card-business blue">
          <small>Direct Business</small>
          <h2>{formatInrPlain(d.direct_business)}</h2>
          <div className="mlm-line-chart mini">
            {(d.quarterly_earnings || [0, 0, 0, 0]).map((v, i) => {
              const max = Math.max(...(d.quarterly_earnings || [1]), 1)
              return <div key={i} className="mlm-line-bar" style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
            })}
          </div>
          <small style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>Q1–Q4 earnings</small>
        </article>

        <article className="mlm-card mlm-card-business blue">
          <small>Direct Active Users</small>
          <h2>{d.direct_active_users}</h2>
          <ProgressBar
            percent={d.subscribers_count > 0 ? Math.round((d.direct_active_users / d.subscribers_count) * 100) : 0}
            color="#3b82f6"
          />
          <small style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>{d.subscribers_count} total subscribers</small>
        </article>

        <article className="mlm-card mlm-card-upgrade">
          <span className="upgrade-icon">🏆</span>
          <p>Upgrade your plan and get more Income</p>
          <Link to="/dashboard/rewards" className="mlm-btn-upgrade">
            View Rewards
          </Link>
        </article>
      </div>
      {d.computed_at && (
        <p className="mlm-hint" style={{ marginTop: 24 }}>
          Data last computed: {new Date(d.computed_at).toLocaleTimeString()} — refreshes on each
          page visit and every 5 minutes. Rental income starts 24 hours after approval and appears
          after 48 hours; it is credited when you open the dashboard.
        </p>
      )}
    </>
  )
}
