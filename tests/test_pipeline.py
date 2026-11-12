import json
from datetime import date
from pathlib import Path

import pytest

from taichinh.pipeline import compute
from taichinh.sheets import tabs
from taichinh.sheets.read_inputs import load_inputs_json

FIX = Path(__file__).parent / "fixtures" / "sheet-inputs-sample.json"


@pytest.fixture(scope="module")
def result():
    return compute(load_inputs_json(FIX), date(2026, 11, 6), seed=1, run_at="2026-11-06T00:00:00Z")


def test_row_counts_and_widths(result):
    assert len(result.plan_rows) == 6 and len(result.tracking_rows) == 2
    assert {r[1] for r in result.plan_rows} == set(tabs.PLAN_OPTIONS)
    assert all(len(r) == len(tabs.HEADERS[tabs.PLAN]) for r in result.plan_rows)
    assert all(len(r) == len(tabs.HEADERS[tabs.TRACKING]) for r in result.tracking_rows)
    assert all(len(r) == len(tabs.HEADERS[tabs.PRICES_LATEST]) for r in result.prices_rows)
    assert "USDVND" in {r[0] for r in result.prices_rows}


def test_chi_gui_uses_only_safe_sleeve(result):
    for r in result.plan_rows:
        ids = {x["asset_id"] for x in json.loads(r[8])}
        if r[1] == "chi_gui":
            assert ids <= {"TK12", "QTP"}
    g2 = {r[1]: json.loads(r[8]) for r in result.plan_rows if r[0] == "G2"}
    assert any(x["asset_id"] in ("VOO", "BTC") or x["asset_id"] == "E1VFVN30"
               for x in g2["tang_truong"])


def test_tracking_values(result):
    t = {r[0]: r for r in result.tracking_rows}
    # G1: 20,000,000 cash set aside + 15,000,000 deposit + 500 * latest E1VFVN30 price
    assert t["G1"][2] > 35_000_000
    assert t["G1"][1] == "2026-11-06" and isinstance(t["G1"][4], bool)
    # G2: QTP manual price 12,500 x 1000 = 12.5m + 2,000 USD cash at the fx spot
    assert t["G2"][2] > 12_500_000 + 2000 * 20_000


def test_cash_and_6_month_book_count_as_deposit_in_drift():
    """A 12-month goal is planned 100% in TK12; holding the money as cash + a 6-month book
    + TK12 is not a drift. Money lent out (CHO_VAY) is value only."""
    from taichinh.sheets.read_inputs import build_inputs

    raw = json.loads(FIX.read_text(encoding="utf-8"))
    raw["Goals"] = [dict(raw["Goals"][0], goal_id="G9", so_tien_dich="100.000.000",
                         ngay_dich="2027-11-06", tien_co_san="0", phuong_an_chon="chi_gui")]
    raw["Holdings"] = [
        {"asset_id": a, "goal_id": "G9", "so_luong": q, "gia_von_vnd": q}
        for a, q in (("TK12", "10.000.000"), ("TK6", "10.000.000"),
                     ("TIEN_MAT", "4.000.000"), ("CHO_VAY", "2.000.000"))
    ]
    res = compute(build_inputs(raw), date(2026, 11, 6), seed=1, run_at="2026-11-06T00:00:00Z")
    row = res.tracking_rows[0]
    assert row[2] == 26_000_000
    drift = {d["asset_id"]: d["lech_pct"] for d in json.loads(row[6])}
    assert abs(drift.get("TK12", 0.0)) < 0.1  # 24m of 26m is safe money; only the loan is outside
