"""Validate the public account list behind the Bank of Canada's three registers."""

from collections import Counter
from datetime import date, datetime, timezone
import hashlib
import json
import re
from urllib.request import Request, urlopen

BASE = "https://www.bankofcanada.ca/regulatory-oversight/retail-payments/"
API = "https://www.bankofcanada.ca/rps-api/cif2/accounts/list"
GROUPS = {
    "registered": "Registered",
    "in_review": "In Review",
    "refused": "Refused",
    "revoked": "Revoked",
}


def parse(raw):
    groups = json.loads(raw)["accounts"]
    if set(groups) != set(GROUPS):
        raise ValueError("Unexpected Bank account groups")
    result = []
    seen = set()
    for group, status in GROUPS.items():
        if not isinstance(groups[group], list):
            raise ValueError("Missing Bank account list")
        for r in groups[group]:
            uid = r["id"].lower()
            if (
                not re.fullmatch("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", uid)
                or uid in seen
            ):
                raise ValueError("Invalid or repeated Bank account ID")
            seen.add(uid)
            en, fr, trade, country = (
                r[k].strip()
                for k in (
                    "en_legal_name",
                    "fr_legal_name",
                    "main_trade_name",
                    "head_office_country",
                )
            )
            if not (en or fr) or r["status"] != status or r["group_label"] != group:
                raise ValueError("Bank account name or status mismatch")
            initial = r["registration_date"] or ""
            applied = r["created_on"][:10] if group == "in_review" else ""
            if initial or status == "Registered":
                date.fromisoformat(initial)
            if applied:
                date.fromisoformat(applied)
            flag = r["has_violations"]
            if type(flag) is not int or flag not in (0, 1):
                raise ValueError("Unknown Bank indicator")
            result.append(
                dict(
                    number=uid,
                    legal=en or fr,
                    alternate=fr if en and fr != en else "",
                    operating=trade,
                    country=country,
                    status=status,
                    initial=initial,
                    applied=applied,
                    violations=bool(flag) if group != "in_review" else None,
                )
            )
    return result


def collect(previous):
    with urlopen(
        Request(
            API,
            headers={
                "User-Agent": "CoolCode Registration Check (+https://coolcode.ca/registrationcheck/)"
            },
        ),
        timeout=60,
    ) as response:
        raw = response.read(12000001)
    if len(raw) > 12000000:
        raise ValueError("Bank response too large")
    rows = parse(raw)
    counts = Counter(r["status"] for r in rows)
    if (
        counts["Registered"] < 1000
        or len(rows) < previous.get("record_count", 0) * 0.78
    ):
        raise ValueError("Review Bank registry coverage")
    if any(
        n >= 10 and not counts[k] for k, n in previous.get("status_counts", {}).items()
    ):
        raise ValueError("Bank status group disappeared")
    return rows, dict(
        source=BASE + "psp-registry/",
        api=API,
        terms="https://www.bankofcanada.ca/terms/",
        checked_at=datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        source_sha256=hashlib.sha256(raw).hexdigest(),
        record_count=len(rows),
        status_counts=dict(counts),
    )
