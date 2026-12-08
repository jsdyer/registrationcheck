"""Refresh independent FINTRAC and Bank of Canada snapshots with source provenance."""
import payments
import argparse
import csv
import gzip
import hashlib
import io
import json
import re
import subprocess
import tempfile
from collections import Counter
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'https://fintrac-canafe.canada.ca/msb-esm/reg-eng.csv'
REGISTRY = 'https://fintrac-canafe.canada.ca/msb-esm/reg-eng'
FIELDS = ['legal', 'operating', 'number', 'website', 'status', 'initial', 'expiry', 'cessation', 'revocation', 'services', 'foreign']
COLUMNS = ['Organization Names (Legal and Operating)', 'MSB Registration Number', 'Website', 'MSB Registration Status',
           'Date Initial MSB Registration Approval', 'MSB Registration Expiry Date', 'MSB Registration Cessation Date',
           'MSB Registration Revocation Date', 'Services Offered', 'Foreign MSB Indicator']
STATUSES = {'Registered', 'Revoked', 'Expired', 'Ceased'}


def parse_csv(raw):
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('cp1252')
    reader = csv.reader(io.StringIO(text, newline=''), strict=True)
    header = [s.strip() for s in next(reader)]
    if any(header.count(s) != 1 for s in COLUMNS):
        raise ValueError('Missing or ambiguous FINTRAC export columns')
    indices = [header.index(c) for c in COLUMNS]
    rows = []
    for record in reader:
        if not record or all(not s.strip() for s in record):
            continue
        if len(record) != len(header):
            raise ValueError(f'Column count changed at CSV line {reader.line_num}')
        names, number, website, status, first, expiry, ceased, revoked, services, foreign = [record[i].strip() for i in indices]
        pair = re.fullmatch(r'Legal Name:\s*(.*?)\s*,\s*Operating Name:\s*(.*)', names, re.S)
        if not pair or not pair[1].strip() or not re.fullmatch(r'[A-Z][0-9]{8,10}', number) or status not in STATUSES:
            raise ValueError(f'Unrecognized registration at CSV line {reader.line_num}')
        for day in (first, expiry, ceased, revoked):
            if day and not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", day):
                raise ValueError(f"Unexpected source date format at CSV line {reader.line_num}")
        rows.append([pair[1].strip(), pair[2].strip(), number, website, status, first, expiry, ceased, revoked, services, foreign])
    if not rows:
        raise ValueError('Empty registry')
    return rows


def download():
    with tempfile.TemporaryDirectory() as temp:
        headers = Path(temp, 'headers')
        csv_path = Path(temp, 'registry.csv')
        subprocess.run(['curl', '--fail', '--show-error', '--silent', '--proto', '=https', '--location',
                        '--proto-redir', '=https', '--max-redirs', '2', '--max-time', '90', '--max-filesize', '30000000',
                        '--dump-header', str(headers), '--output', str(csv_path), SOURCE], check=True)
        dates = re.findall(r'^last-modified:\s*(.+)$', headers.read_text('iso-8859-1'), re.I | re.M)
        modified = parsedate_to_datetime(dates[-1].strip()).astimezone(timezone.utc).isoformat() if dates else None
        return csv_path.read_bytes(), modified


def fintrac(previous):
    raw, modified = download()
    rows = parse_csv(raw)
    if len(rows) < max(1000, previous.get('record_count', 0) * 0.78):
        raise ValueError('Unexpected registry size decrease. Retaining prior capture pending review.')
    numbers = Counter(r[2] for r in rows)
    status = {'source': REGISTRY, 'csv': SOURCE, 'file_modified_at': modified,
              'checked_at': datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
              'source_sha256': hashlib.sha256(raw).hexdigest(), 'source_bytes': len(raw),
              'record_count': len(rows),
              'distinct_numbers': len(numbers), 'repeated_numbers': sum(n > 1 for n in numbers.values()),
              'status_counts': dict(sorted(Counter(r[4] for r in rows).items()))}
    return rows,status


def collect(folder):
    path=folder/'status.json'
    status=json.loads(path.read_text()) if path.exists() else {}
    data={}
    if status:
        old=gzip.decompress((folder/'registry.json.gz').read_bytes())
        if hashlib.sha256(old).hexdigest()!=status['data_sha256']:
            raise ValueError('Previous snapshot checksum mismatch')
        data=json.loads(old)
    bank=status.pop('bank',{})
    failed=[]
    for name,fetch,prior in [('rows',fintrac,status),('bank',payments.collect,bank)]:
        try:
            rows,meta=fetch(prior)
        except Exception as exc:
            if not data.get(name):
                raise
            failed.append(name)
            prior['failed_attempt_at']=datetime.now(timezone.utc).replace(microsecond=0).isoformat()
            print(f'::warning::{name} check failed ({type(exc).__name__}). Keeping its previous verified date.')
        else:
            data[name]=rows
            if name=='rows':
                data['fields']=FIELDS
                status=meta
            else:
                bank=meta
    if len(failed)==2:
        raise RuntimeError('Neither registry could be refreshed')
    status['bank']=bank
    payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
    status['data_sha256']=hashlib.sha256(payload).hexdigest()
    folder.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        temp = Path(temp)
        (temp / 'registry.json.gz').write_bytes(gzip.compress(payload, mtime=0))
        (temp / 'status.json').write_text(json.dumps(status, indent=2) + '\n')
        for name in ('registry.json.gz', 'status.json'):
            (temp / name).replace(folder / name)
    print(f"Saved {len(data['rows']):,} FINTRAC rows and {len(data['bank']):,} Bank accounts.")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    collect(ROOT / 'web/data')
