import { Link } from 'react-router-dom'
import { useLiveDashboard } from '../../hooks/useLiveDashboard.js'

export default function DashboardActivate() {
  const { data: d, loading, error, refresh } = useLiveDashboard()

  if (loading && !d) return <div className="mlm-loading">Loading…</div>
  if (error && !d) {
    return (
      <div className="mlm-loading">
        <p className="form-message error">{error}</p>
        <button type="button" className="btn btn-primary" onClick={refresh}>Retry</button>
      </div>
    )
  }
  if (!d) return <div className="mlm-loading">Loading…</div>

  const active = d.package_amount > 0
  const minL = d.referral_plan?.min_investment || 250000

  return (
    <>
      <h2 className="mlm-page-title">Activate</h2>
      <div className={`mlm-activate-status ${active ? 'on' : 'off'}`}>
        <h3>{active ? 'Account Active' : 'Account Inactive'}</h3>
        <p>
          {active
            ? `Your ${d.rank} membership is active with package Rs ${d.package_amount.toLocaleString('en-IN')}. ${d.level_open} referral levels open — levels unlock when you refer members (1→5, 2→12, 3→19, 4→24).`
            : `Minimum investment Rs ${minL.toLocaleString('en-IN')} to activate. Referral levels unlock when you refer members, not on joining.`}
        </p>
        <span className="mlm-rank-badge">{d.rank}</span>
      </div>
      {!active && (
        <Link to="/dashboard/deposit" className="btn btn-primary" style={{ marginTop: 16 }}>
          View deposit options
        </Link>
      )}
      <Link to="/dashboard/rewards" className="btn btn-outline" style={{ marginTop: 12 }}>
        View reward ranks
      </Link>
    </>
  )
}
