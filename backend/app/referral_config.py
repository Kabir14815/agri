"""Referral plan constants — no imports from referral/referral_bonus (avoids circular deps)."""
from __future__ import annotations

MIN_INVESTMENT = 250_000.0
REFERRAL_TREE_MAX_LEVELS = 24
DIRECT_BONUS_RATE = 0.02
DIRECT_BONUS_LEVELS = 5

# Direct referrals given → genealogy levels unlocked (max 24).
# Levels open when you refer members — not when you join / activate a package.
# 1 referral → 5 | 2 → 12 | 3 → 19 | 4+ → 24
LEVEL_UNLOCK_BY_REFERRALS = (
    (1, 5),
    (2, 12),
    (3, 19),
    (4, 24),
)

# Kept for deposit/activation messaging only — package no longer unlocks levels.
LEVEL_UNLOCK_TIERS = (
    (250_000, 5),
    (500_000, 12),
    (750_000, 19),
    (1_000_000, 24),
)


def is_active_investor(package_amount: float) -> bool:
    return float(package_amount or 0) >= MIN_INVESTMENT


def level_open_for_package(package_amount: float) -> int:
    """Deprecated for unlock: package/joining alone must not open levels.

    Prefer compute_level_open() / level_open_for_referrals(). Kept for older
    imports and deposit-threshold UI only.
    """
    pkg = float(package_amount or 0)
    open_levels = 0
    for threshold, levels in LEVEL_UNLOCK_TIERS:
        if pkg >= threshold:
            open_levels = levels
    return open_levels


def level_open_for_referrals(direct_referral_count: int) -> int:
    """How many genealogy levels open based on direct referrals given."""
    count = int(direct_referral_count or 0)
    open_levels = 0
    for threshold, levels in LEVEL_UNLOCK_BY_REFERRALS:
        if count >= threshold:
            open_levels = levels
    return open_levels


def compute_level_open(package_amount: float, direct_referral_count: int) -> int:
    """Levels open only from referrals given — never from joining/package alone."""
    return level_open_for_referrals(direct_referral_count)


def next_level_unlock_amount(current_package: float) -> float | None:
    """Legacy helper: next package tier (unused for level unlock)."""
    pkg = float(current_package or 0)
    for threshold, _levels in LEVEL_UNLOCK_TIERS:
        if pkg < threshold:
            return threshold
    return None


def next_level_unlock_referrals(direct_referral_count: int) -> int | None:
    """How many direct referrals are needed to reach the next unlock tier."""
    count = int(direct_referral_count or 0)
    for threshold, _levels in LEVEL_UNLOCK_BY_REFERRALS:
        if count < threshold:
            return threshold
    return None
