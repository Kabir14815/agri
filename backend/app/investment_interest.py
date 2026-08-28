"""Daily rental income: 10% per month gross.
Deductions on gross interest:
  - TDS  : 2% of gross interest
  - Service charge: 8% of gross interest
  - Net  : gross − TDS − service charge  (= 90% of gross)

Timing after package approval / activation:
  - Daily income starts accruing 24 hours after approval.
  - Credited / shown to the member only after that first earning day ends
    (48 hours after approval in total).

Missing daily crop photo → that day's income is not credited (penalty tracked separately).
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Callable, Dict, Optional

MONTHLY_GROSS_RATE = 0.10
TDS_ON_INTEREST_RATE = 0.02
SERVICE_CHARGE_RATE = 0.08
DAYS_PER_MONTH = 30
MAX_CATCHUP_DAYS = 90
INTEREST_CAP_MULTIPLIER = 10  # max lifetime net interest = 10× principal (e.g. ₹2.5L → ₹25L)
INTEREST_START_DELAY = timedelta(hours=24)
INTEREST_DISPLAY_DELAY = timedelta(hours=48)


def interest_earning_cap(principal: float) -> float:
    if principal <= 0:
        return 0.0
    return round(principal * INTEREST_CAP_MULTIPLIER, 2)


def interest_earned_so_far(stats: dict) -> float:
    return float(stats.get("investment_interest_total", 0) or 0)


def interest_remaining_cap(stats: dict, principal: float) -> float:
    return max(0.0, interest_earning_cap(principal) - interest_earned_so_far(stats))


def _cap_daily_credit(
    stats: dict, principal: float, gross: float, tds: float, net: float,
    service_charge: float = 0.0,
) -> tuple[float, float, float, float]:
    """Scale a day's income so lifetime net never exceeds 10× principal.
    Returns (gross, tds, service_charge, net).
    """
    remaining = interest_remaining_cap(stats, principal)
    if remaining <= 0 or net <= 0:
        return 0.0, 0.0, 0.0, 0.0
    if net <= remaining:
        return gross, tds, service_charge, net
    ratio = remaining / net
    return (
        round(gross * ratio, 4),
        round(tds * ratio, 4),
        round(service_charge * ratio, 4),
        round(remaining, 4),
    )


def investment_principal(stats: dict, user_amount: float = 0) -> float:
    return float(
        stats.get("investment_principal")
        or stats.get("package_amount")
        or user_amount
        or 0
    )


def daily_interest_breakdown(principal: float) -> Dict[str, float]:
    if principal <= 0:
        return {"gross": 0.0, "tds": 0.0, "service_charge": 0.0, "net": 0.0}
    gross = round(principal * MONTHLY_GROSS_RATE / DAYS_PER_MONTH, 4)
    tds = round(gross * TDS_ON_INTEREST_RATE, 4)
    service_charge = round(gross * SERVICE_CHARGE_RATE, 4)
    net = round(gross - tds - service_charge, 4)
    return {"gross": gross, "tds": tds, "service_charge": service_charge, "net": net}


def _parse_date(value: Optional[str]) -> Optional[date]:
    if not value:
        return None
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _parse_datetime(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        if text.endswith("Z"):
            text = text[:-1]
        return datetime.fromisoformat(text)
    except ValueError:
        d = _parse_date(text)
        if d:
            return datetime.combine(d, datetime.min.time())
        return None


def interest_activated_at(stats: dict) -> Optional[datetime]:
    """UTC datetime when package was first approved / interest clock started."""
    activated = _parse_datetime(stats.get("interest_activated_at"))
    if activated:
        return activated
    # Legacy rows only stored the approval calendar date.
    start = _parse_date(stats.get("interest_accrual_start"))
    if start:
        return datetime.combine(start, datetime.min.time())
    return None


def first_earnable_date(stats: dict, activated: Optional[datetime] = None) -> Optional[date]:
    """First calendar day that can earn rental income (24h after approval)."""
    activated = activated or interest_activated_at(stats)
    if not activated:
        return _parse_date(stats.get("interest_accrual_start"))
    return (activated + INTEREST_START_DELAY).date()


def interest_display_unlocked(stats: dict, now: Optional[datetime] = None) -> bool:
    """True once income may be credited and shown (48h after approval)."""
    activated = interest_activated_at(stats)
    if not activated:
        return True
    return (now or datetime.utcnow()) >= activated + INTEREST_DISPLAY_DELAY


def _clear_today_display(stats: dict) -> dict:
    stats["investment_interest_today"] = 0.0
    stats["investment_tds_today"] = 0.0
    stats["investment_service_charge_today"] = 0.0
    stats["interest_penalty_today"] = 0.0
    return stats


def initialize_accrual_fields(
    stats: dict,
    principal: float,
    on_date: Optional[date] = None,
    activated_at: Optional[datetime] = None,
) -> dict:
    now = activated_at or datetime.utcnow()
    today = on_date or now.date()
    stats = dict(stats)
    stats["investment_principal"] = float(principal)
    if principal > 0 and not stats.get("interest_accrual_start"):
        # Clock starts at approval; first earnable day begins 24h later.
        stats["interest_activated_at"] = now.replace(microsecond=0).isoformat()
        first_earn = (now + INTEREST_START_DELAY).date()
        stats["interest_accrual_start"] = first_earn.isoformat()
        # Last finalized day is the day before the first earnable day so the
        # first credit can only happen after that day ends (~48h from approval).
        stats["interest_last_accrual_date"] = (first_earn - timedelta(days=1)).isoformat()
    elif principal > 0 and not stats.get("interest_activated_at"):
        # Backfill activation timestamp for older activated accounts.
        start = _parse_date(stats.get("interest_accrual_start")) or today
        stats["interest_activated_at"] = datetime.combine(start, datetime.min.time()).isoformat()
    stats.setdefault("investment_interest_total", 0.0)
    stats.setdefault("investment_tds_total", 0.0)
    stats.setdefault("investment_interest_gross_total", 0.0)
    stats.setdefault("investment_interest_today", 0.0)
    stats.setdefault("investment_tds_today", 0.0)
    stats.setdefault("investment_service_charge_today", 0.0)
    stats.setdefault("interest_penalty_total", 0.0)
    stats.setdefault("interest_penalty_today", 0.0)
    stats.setdefault("interest_missed_days_total", 0)
    return stats


def _apply_today_display(
    stats: dict,
    principal: float,
    today: date,
    daily_log_checker: Optional[Callable[[date], bool]],
    now: Optional[datetime] = None,
) -> dict:
    if not interest_display_unlocked(stats, now):
        return _clear_today_display(stats)

    # Do not project "today" income before the first earnable calendar day.
    first_earn = first_earnable_date(stats)
    if first_earn and today < first_earn:
        return _clear_today_display(stats)

    daily = daily_interest_breakdown(principal)
    compliant = daily_log_checker is None or daily_log_checker(today)
    if compliant and interest_remaining_cap(stats, principal) > 0:
        gross, tds, sc, net = _cap_daily_credit(
            stats, principal, daily["gross"], daily["tds"], daily["net"],
            daily["service_charge"],
        )
        stats["investment_interest_today"] = round(net, 2)
        stats["investment_tds_today"] = round(tds, 2)
        stats["investment_service_charge_today"] = round(sc, 2)
        stats["interest_penalty_today"] = 0.0
    else:
        stats["investment_interest_today"] = 0.0
        stats["investment_tds_today"] = 0.0
        stats["investment_service_charge_today"] = 0.0
        stats["interest_penalty_today"] = (
            round(daily["net"], 2) if not compliant else 0.0
        )
    return stats


def accrue_through_today(
    stats: dict,
    user_amount: float = 0,
    today: Optional[date] = None,
    daily_log_checker: Optional[Callable[[date], bool]] = None,
    now: Optional[datetime] = None,
) -> tuple[dict, Optional[Dict[str, Any]]]:
    """
    Accrue missing daily interest up to today (UTC).

    Income starts 24h after approval. Wallet credit and UI display unlock only
    after 48h (once the first earning day has ended). Each day still requires a
    daily crop photo or that day's net interest is penalized (not credited).

    Returns (updated_stats, accrual_summary or None if nothing accrued).
    """
    now = now or datetime.utcnow()
    today = today or now.date()
    principal = investment_principal(stats, user_amount)
    stats = initialize_accrual_fields(stats, principal, today)

    if principal <= 0:
        return _clear_today_display(stats), None

    # Until 48h after approval: no credits and no "today" income shown.
    if not interest_display_unlocked(stats, now):
        return _clear_today_display(stats), None

    first_earn = first_earnable_date(stats) or today
    last = _parse_date(stats.get("interest_last_accrual_date"))
    if last is None:
        last = first_earn - timedelta(days=1)
        stats["interest_last_accrual_date"] = last.isoformat()

    # Never finalize a day before the first earnable day.
    if last < first_earn - timedelta(days=1):
        last = first_earn - timedelta(days=1)
        stats["interest_last_accrual_date"] = last.isoformat()

    if last >= today:
        stats = _apply_today_display(stats, principal, today, daily_log_checker, now)
        return stats, None

    # Finalize through yesterday only — members have all of today to upload a photo.
    accrual_end = today - timedelta(days=1)
    if accrual_end < first_earn:
        stats = _apply_today_display(stats, principal, today, daily_log_checker, now)
        return stats, None

    if last >= accrual_end:
        stats = _apply_today_display(stats, principal, today, daily_log_checker, now)
        return stats, None

    days = min((accrual_end - last).days, MAX_CATCHUP_DAYS)
    if days <= 0:
        stats = _apply_today_display(stats, principal, today, daily_log_checker, now)
        return stats, None

    daily = daily_interest_breakdown(principal)
    total_gross = 0.0
    total_tds = 0.0
    total_net = 0.0
    penalty_gross = 0.0
    penalty_tds = 0.0
    penalty_net = 0.0
    missed_days = 0
    penalty_days: list[dict] = []
    base_earned = interest_earned_so_far(stats)

    cap_reached = False
    for offset in range(1, days + 1):
        if cap_reached:
            break
        accrual_date = last + timedelta(days=offset)
        if accrual_date < first_earn:
            continue
        compliant = daily_log_checker is None or daily_log_checker(accrual_date)
        if compliant:
            scratch = {**stats, "investment_interest_total": base_earned + total_net}
            gross, tds, sc, net = _cap_daily_credit(
                scratch, principal, daily["gross"], daily["tds"], daily["net"],
                daily["service_charge"],
            )
            if net <= 0:
                cap_reached = True
                break
            total_gross += gross
            total_tds += tds
            total_net += net
        else:
            missed_days += 1
            penalty_gross += daily["gross"]
            penalty_tds += daily["tds"]
            penalty_net += daily["net"]
            penalty_days.append(
                {
                    "log_date": accrual_date.isoformat(),
                    "gross": round(daily["gross"], 4),
                    "tds": round(daily["tds"], 4),
                    "net": round(daily["net"], 4),
                }
            )

    total_gross = round(total_gross, 2)
    total_tds = round(total_tds, 2)
    total_net = round(total_net, 2)
    penalty_gross = round(penalty_gross, 2)
    penalty_tds = round(penalty_tds, 2)
    penalty_net = round(penalty_net, 2)

    stats["interest_last_accrual_date"] = accrual_end.isoformat()
    stats["investment_principal"] = principal
    stats["investment_interest_gross_total"] = round(
        float(stats.get("investment_interest_gross_total", 0)) + total_gross, 2
    )
    stats["investment_tds_total"] = round(
        float(stats.get("investment_tds_total", 0)) + total_tds, 2
    )
    stats["investment_interest_total"] = round(
        float(stats.get("investment_interest_total", 0)) + total_net, 2
    )
    stats["investment_return_income"] = stats["investment_interest_total"]
    stats["interest_penalty_total"] = round(
        float(stats.get("interest_penalty_total", 0)) + penalty_net, 2
    )
    stats["interest_missed_days_total"] = int(
        stats.get("interest_missed_days_total", 0) or 0
    ) + missed_days

    stats = _apply_today_display(stats, principal, today, daily_log_checker, now)

    if total_net <= 0 and missed_days <= 0:
        return stats, None

    income_wallet = float(stats.get("income_wallet", 0) or 0)
    stats["income_wallet"] = round(income_wallet + total_net, 2)
    stats["total_earning"] = round(float(stats.get("total_earning", 0) or 0) + total_net, 2)

    return stats, {
        "days": days,
        "credited_days": days - missed_days,
        "missed_days": missed_days,
        "principal": principal,
        "gross": total_gross,
        "tds": total_tds,
        "net": total_net,
        "penalty_gross": penalty_gross,
        "penalty_tds": penalty_tds,
        "penalty_net": penalty_net,
        "penalty_days": penalty_days,
        "daily_gross": daily["gross"],
        "daily_tds": daily["tds"],
        "daily_net": daily["net"],
    }


def investment_summary(stats: dict, user_amount: float = 0) -> Dict[str, Any]:
    principal = investment_principal(stats, user_amount)
    daily = daily_interest_breakdown(principal)
    monthly_gross = round(principal * MONTHLY_GROSS_RATE, 2)
    monthly_tds = round(monthly_gross * TDS_ON_INTEREST_RATE, 2)
    monthly_service_charge = round(monthly_gross * SERVICE_CHARGE_RATE, 2)
    monthly_net = round(monthly_gross - monthly_tds - monthly_service_charge, 2)
    cap = interest_earning_cap(principal)
    earned = interest_earned_so_far(stats)
    remaining = interest_remaining_cap(stats, principal)
    activated = interest_activated_at(stats)
    first_earn = first_earnable_date(stats, activated)
    display_unlocked = interest_display_unlocked(stats)
    display_unlock_at = (
        (activated + INTEREST_DISPLAY_DELAY).isoformat() if activated else None
    )
    return {
        "principal": principal,
        "monthly_gross_rate_percent": round(MONTHLY_GROSS_RATE * 100, 2),
        "tds_on_interest_percent": round(TDS_ON_INTEREST_RATE * 100, 2),
        "service_charge_percent": round(SERVICE_CHARGE_RATE * 100, 2),
        "interest_cap_net": cap,
        "interest_remaining_net": round(remaining, 2),
        "interest_cap_reached": remaining <= 0 and principal > 0,
        "interest_cap_multiplier": INTEREST_CAP_MULTIPLIER,
        "monthly_gross": monthly_gross,
        "monthly_tds": monthly_tds,
        "monthly_service_charge": monthly_service_charge,
        "monthly_net": monthly_net,
        "daily_gross": daily["gross"],
        "daily_tds": daily["tds"],
        "daily_service_charge": daily["service_charge"],
        "daily_net": daily["net"],
        "total_interest_net": earned,
        "total_tds": float(stats.get("investment_tds_total", 0) or 0),
        "total_service_charge": float(stats.get("investment_service_charge_total", 0) or 0),
        "lifetime_after_tds_before_penalty": round(
            earned + float(stats.get("interest_penalty_total", 0) or 0), 2
        ),
        "interest_today_net": float(stats.get("investment_interest_today", 0) or 0),
        "tds_today": float(stats.get("investment_tds_today", 0) or 0),
        "service_charge_today": float(stats.get("investment_service_charge_today", 0) or 0),
        "penalty_total": float(stats.get("interest_penalty_total", 0) or 0),
        "penalty_today": float(stats.get("interest_penalty_today", 0) or 0),
        "missed_days_total": int(stats.get("interest_missed_days_total", 0) or 0),
        "last_accrual_date": stats.get("interest_last_accrual_date"),
        "interest_activated_at": activated.isoformat() if activated else None,
        "first_earnable_date": first_earn.isoformat() if first_earn else None,
        "interest_display_unlocked": display_unlocked,
        "interest_display_unlock_at": display_unlock_at,
        "interest_start_delay_hours": int(INTEREST_START_DELAY.total_seconds() // 3600),
        "interest_display_delay_hours": int(INTEREST_DISPLAY_DELAY.total_seconds() // 3600),
    }
