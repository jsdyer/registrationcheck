"""Validate the offline capture and publish readable records and provenance."""
from collections import Counter
from datetime import date
from hashlib import sha256
from html import escape
import gzip
import json


def publish(stage):
    folder = stage / 'data'
    status = json.loads((folder / 'status.json').read_text())
    archive = folder / 'registry.json.gz'
    payload = gzip.decompress(archive.read_bytes())
    if sha256(payload).hexdigest() != status['data_sha256']:
        raise ValueError('Data and source manifest came from different captures')
    registry = json.loads(payload)
    fields, rows = registry['fields'], registry['rows']
    if len(rows) != status['record_count'] or len(rows) != sum(status['status_counts'].values()):
        raise ValueError('Saved record count mismatch')
    (folder / 'registry.json').write_bytes(payload)
    archive.unlink()
    dates = (f"The CSV was last modified on {escape(status['file_modified_at'][:10])} UTC."
             if status['file_modified_at'] else 'FINTRAC did not supply an HTTP modification date.')
    summary = (f"{len(rows):,} source rows cover {status['distinct_numbers']:,} distinct registration numbers. "
               f"{dates} This copy was checked on {escape(status['checked_at'][:10])} UTC.")
    bank=status['bank']
    accounts=registry['bank']
    if (len(accounts)!=bank['record_count'] or len({r['number'] for r in accounts})!=len(accounts)
            or Counter(r['status'] for r in accounts)!=bank['status_counts']):
        raise ValueError('Bank snapshot and counts disagree')
    counts=bank['status_counts']
    bank_summary='Bank of Canada lists checked '+date.fromisoformat(bank['checked_at'][:10]).isoformat()+' UTC. '+', '.join(
        f"{counts.get(key,0):,} {key.lower()}" for key in ('Registered','In Review','Refused','Revoked'))+'.'
    def warning(meta):
        return (' The '+date.fromisoformat(meta['failed_attempt_at'][:10]).isoformat()+
                ' UTC check failed. The previous verified copy is shown.') if meta.get('failed_attempt_at') else ''
    summary+=warning(status)
    bank_summary+=warning(bank)
    page = stage / 'index.html'
    page.write_text(page.read_text().replace('<!-- record-summary -->',summary).replace('<!-- bank-summary -->',bank_summary))
    example = [dict(zip(fields, r, strict=True)) for r in rows if r[fields.index('number')] == 'M15193392']
    if example:
        parts = []
        for r in example:
            legal, operating, website, state, expiry = [escape(r[k]) for k in ('legal','operating','website','status','expiry')]
            parts.append(f'<p>Registration <a href="../#msb=M15193392">M15193392</a> lists <strong>{legal}</strong> as the legal name, '
                         f'<strong>{operating}</strong> as the operating name and <strong>{website or "Not supplied"}</strong> as its submitted website. '
                         f'The status reads <strong>{state}</strong>. The printed expiry is <strong>{expiry or "Not supplied"}</strong>.</p>')
        worked = ''.join(parts)
    else:
        worked = '<p>The current file contains no row for the previous example, M15193392. Open the official register to check a new number.</p>'
    paypal = [dict(zip(fields, row, strict=True)) for row in rows
              if row[fields.index('legal')].strip().upper() == 'PAYPAL CANADA CO.']
    lines = []
    for record in sorted(paypal, key=lambda r: r['initial'], reverse=True):
        number = escape(record['number'])
        dates = [f'{label} {escape(record[key])}' for key, label in
                 [('initial','Registered'), ('expiry','Printed expiry'), ('cessation','Ceased'),
                  ('revocation','Revoked')] if record[key]]
        lines.append(f'<li><a href="../#msb={number}">{number}</a> · <strong>{escape(record["status"])}</strong>'
                     f'<br>{escape(record["operating"])}<br>{" · ".join(dates)}</li>')
    records = ('<ul>' + ''.join(lines) + '</ul>' if lines else
               '<p>This edition has no exact PayPal Canada Co. match. Check the current register.</p>')
    records += '<p>' + summary + '</p>'
    guide = stage / 'guide/index.html'
    guide.write_text(guide.read_text().replace('<!-- record-summary -->',summary).replace('<!-- bank-summary -->',bank_summary).replace('<!-- wise-example -->',worked).replace('<!-- paypal-example -->',records))
    base = 'https://coolcode.ca/registrationcheck/'
    (stage / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                       + ''.join(f'  <url><loc>{base}{p}</loc></url>\n' for p in ('','guide/')) + '</urlset>\n')
