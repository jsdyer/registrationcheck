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
