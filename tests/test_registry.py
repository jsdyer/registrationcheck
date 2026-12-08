import csv
import io
import unittest
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from refresh import COLUMNS, parse_csv


class RegistryTests(unittest.TestCase):
    def base(self):
        return ['Legal Name: Name, Inc., \nOperating Name: Transfer, Division', 'N100000001\xa0',
                'https://example.org/ca/', 'Registered','2009-12-19','2029-04-31','','','Money Transferring','No']

    def csv_file(self, rows):
        f = io.StringIO(newline='')
        writer = csv.writer(f)
        writer.writerow(COLUMNS)
        writer.writerows(rows)
        return f.getvalue().encode('cp1252')

    def test_preserves_rows_names_and_as_printed_status(self):
        rows = parse_csv(self.csv_file([self.base(), self.base()]))
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0][:3],['Name, Inc.','Transfer, Division','N100000001'])
        self.assertEqual(rows[0][4:7],['Registered','2009-12-19','2029-04-31'])

    def test_rejects_unknown_status_and_broken_input(self):
        row = self.base()
        row[3] = 'Unexpected'
        with self.assertRaises(ValueError):
            parse_csv(self.csv_file([row]))
        with self.assertRaises(ValueError):
            parse_csv(b'short,header\r\na,b')

class BankTests(unittest.TestCase):
    def test_status_mismatch_duplicate_and_missing_groups_fail(self):
        import json, payments
        groups={k:[] for k in payments.GROUPS}
        row=dict(id='251b221d-5b98-ef11-8a68-000d3a84a24c',en_legal_name='',fr_legal_name='Exemple',
                 main_trade_name='Demo',head_office_country='Canada',status='In Review',group_label='in_review',
                 registration_date=None,created_on='2026-01-02 10:00:00',has_violations=0)
        groups['in_review'].append(row)
        def parse():return payments.parse(json.dumps(dict(accounts=groups)))
        self.assertEqual(parse()[0]['legal'],'Exemple')
        self.assertEqual(parse()[0]['applied'],'2026-01-02')
        self.assertIsNone(parse()[0]['violations'])
        groups['in_review'].append(row)
        with self.assertRaises(ValueError):parse()
        groups['in_review'].pop()
        row['status']='Registered'
        with self.assertRaises(ValueError):parse()
        groups.pop('refused')
        with self.assertRaises(ValueError):parse()

    def test_independent_failures_keep_the_original_dates(self):
        import tempfile,json,refresh,shutil
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name in ('registry.json.gz','status.json'):
                shutil.copy(Path(__file__).parents[1]/'web/data'/name,root)
            status=lambda:json.loads((root/'status.json').read_text())
            before=status()
            with patch('refresh.fintrac',side_effect=ValueError),patch('payments.collect',return_value=([{}],dict(checked_at='later'))):
                refresh.collect(root)
            self.assertEqual(status()['checked_at'],before['checked_at'])
            self.assertIn('failed_attempt_at',status())
            self.assertEqual(status()['bank']['checked_at'],'later')
            with patch('refresh.fintrac',return_value=([[]],dict(checked_at='new'))),patch('payments.collect',side_effect=ValueError):
                refresh.collect(root)
            self.assertEqual(status()['checked_at'],'new')
            self.assertIn('failed_attempt_at',status()['bank'])
            self.assertEqual(status()['bank']['checked_at'],'later')
            with patch('refresh.fintrac',side_effect=ValueError),patch('payments.collect',side_effect=ValueError):
                with self.assertRaises(RuntimeError):refresh.collect(root)
