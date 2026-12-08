"""기본 데이터(0002)와 구글폼 과거 주문 이관(0003) SQL 생성.

사용: python3 scripts/build_seed.py <구글폼 응답 JSON(values 배열)>
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "private"))
from catalog import BRANCHES, CATEGORIES, NOTE_COL, PRODUCTS  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "private"  # 공개 저장소에 올리지 않음


def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, list):
        return "array[" + ",".join(str(x) for x in v) + "]::int[]"
    return "'" + str(v).replace("'", "''") + "'"


def seed_sql():
    lines = ["-- 기본 데이터: 카테고리 / 지점 / 상품 (구글폼·단가표 기준 2026-12-08)", ""]
    for code, ko, vi, sort in CATEGORIES:
        lines.append(f"insert into public.categories (code, name_ko, name_vi, sort) values ({q(code)}, {q(ko)}, {q(vi)}, {sort});")
    lines.append("")
    for ko, vi, sort in BRANCHES.values():
        lines.append(f"insert into public.branches (name_ko, name_vi, sort) values ({q(ko)}, {q(vi)}, {sort});")
    lines.append("")
    for i, (key, cat, ko, vi, unit, price, step, quick, desc, active, _cols) in enumerate(PRODUCTS):
        lines.append(
            "insert into public.products (legacy_key, category_id, name_ko, name_vi, unit, price, qty_step, quick_qty, description_ko, active, sort) "
            f"values ({q(key)}, (select id from public.categories where code = {q(cat)}), {q(ko)}, {q(vi)}, {q(unit)}, {price}, {step}, {q(quick)}, {q(desc)}, {q(active)}, {(i + 1) * 10});"
        )
    lines.append("")
    lines.append("insert into public.notices (body_ko, body_vi) values ("
                 "'새 주문 시스템입니다. 주문 후 \"주문 내역\"에서 접수 전까지 수정·취소할 수 있습니다.', "
                 "'Hệ thống đặt hàng mới. Sau khi đặt, có thể sửa/hủy trong \"Lịch sử đơn\" trước khi được xác nhận.');")
    return "\n".join(lines) + "\n"


TS = re.compile(r"(\d{4})\. (\d{1,2})\. (\d{1,2}) (오전|오후) (\d{1,2}):(\d{2}):(\d{2})")


def parse_ts(s):
    m = TS.match(s.strip())
    if not m:
        raise ValueError(s)
    y, mo, d, ap, h, mi, se = m.groups()
    h = int(h) % 12 + (12 if ap == "오후" else 0)
    return f"{y}-{int(mo):02d}-{int(d):02d} {h:02d}:{mi}:{se}+07"


def num(s):
    s = (s or "").strip().replace(",", ".")
    try:
        v = float(s)
    except ValueError:
        return None
    return v if v > 0 else None


PACK_SIZE = {"seal_knife": 5000, "logo_paper": 1000}


def import_sql(values):
    rows = values[1:]
    col_to_key = {}
    prices = {}
    for key, _cat, ko, vi, unit, price, *_rest, cols in PRODUCTS:
        prices[key] = (ko, vi, unit, price)
        for c in cols:
            col_to_key[c] = key

    out = [
        "-- 구글폼 과거 주문 이관 (현재 단가 기준 금액 — 2025-10-02 가격 인상 이전 주문은 실제 청구액과 다를 수 있음)",
        "-- 이관 주문은 모두 '완료 + 결제완료' 처리 (미수금 0에서 시작)",
        "",
    ]
    per_day = defaultdict(int)
    skipped = 0
    count = 0
    for r in rows:
        r = r + [""] * (60 - len(r))
        branch = BRANCHES.get(r[1].strip())
        if not branch:
            skipped += 1
            continue
        ts = parse_ts(r[0])
        items = defaultdict(float)
        for c, key in col_to_key.items():
            v = num(r[c])
            if v:
                # 묶음 상품을 낱개 수로 입력한 경우 (예: 실링칼 5000) → 묶음 수로 환산
                pack = PACK_SIZE.get(key)
                if pack and v >= 100:
                    v = round(v / pack, 2)
                items[key] += v
        if not items:
            skipped += 1
            continue
        day = ts[2:10].replace("-", "")
        per_day[day] += 1
        order_no = f"G{day}-{per_day[day]:03d}"
        note = r[NOTE_COL].strip() or None
        total = 0
        item_sql = []
        for key, qty in items.items():
            ko, vi, unit, price = prices[key]
            line = round(price * qty)
            total += line
            item_sql.append(
                f"(v_id, (select id from public.products where legacy_key = {q(key)}), {q(ko)}, {q(vi)}, {q(unit)}, {price}, {qty}, {line})"
            )
        out.append("do $$ declare v_id uuid; begin")
        out.append(
            "  insert into public.orders (order_no, branch_id, status, note, admin_note, total, paid_at, source, created_at, updated_at) values "
            f"({q(order_no)}, (select id from public.branches where name_ko = {q(branch[0])}), 'completed', {q(note)}, "
            f"'구글폼 이관 (현재 단가 기준)', {total}, {q(ts)}, 'google_form', {q(ts)}, {q(ts)}) returning id into v_id;"
        )
        out.append("  insert into public.order_items (order_id, product_id, name_ko, name_vi, unit, unit_price, qty, line_total) values")
        out.append("  " + ",\n  ".join(item_sql) + ";")
        out.append("end $$;")
        count += 1
    print(f"imported={count} skipped={skipped}", file=sys.stderr)
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    (OUT / "0002_seed.sql").write_text(seed_sql(), encoding="utf-8")
    if len(sys.argv) > 1:
        values = json.load(open(sys.argv[1], encoding="utf-8"))["values"]
        (OUT / "0003_import_google_form.sql").write_text(import_sql(values), encoding="utf-8")
