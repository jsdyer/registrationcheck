# Registration Check

[Search the Canadian MSB registry](https://coolcode.ca/registrationcheck/) by FINTRAC registration number, legal name, operating name or submitted website. The result includes FINTRAC’s exact status and its registration, expiry, cessation and revocation dates where supplied.

<!-- coolcode:guide -->
Search a money services business by MSB number, legal or operating name, or submitted website hostname. Compare all the rows listed under a number and use the printed status alongside the dates. FINTRAC may keep a registration active while a renewal is being processed. Registration does not mean FINTRAC licenses or endorses the business.
<!-- /coolcode:guide -->

## Using a record

The [source guide](https://coolcode.ca/registrationcheck/guide/) includes a worked example. Open [M15193392](https://coolcode.ca/registrationcheck/#msb=M15193392) to compare the legal and operating names with its website and published dates. Search partial names or exact numbers. Website searches compare the whole hostname and treat a leading www. as optional. A website match cannot authenticate a message or establish control of a domain. Submitted sites appear as text. Queries and selected records stay in the browser. A shared fragment carries only the selected public registration number.

FINTRAC’s [register and status definitions](https://fintrac-canafe.canada.ca/msb-esm/reg-eng) identify four statuses. Always display the status FINTRAC supplies. A registered business may have a printed expiry date before the file’s modification date. The public export supplies no renewal history for an individual registration. Some registration numbers appear on multiple rows, sometimes with different statuses. Record details retain every row under a selected number. An empty search result cannot establish a registration violation.

## Source and schedule

FINTRAC publishes its [English CSV](https://fintrac-canafe.canada.ca/msb-esm/reg-eng.csv) monthly. The [federal open data catalogue](https://open.canada.ca/data/en/dataset/8beacccf-3b54-4d12-9cf7-24e2ada90a83) documents the source and reuse under the Open Government Licence – Canada. The collector checks Mondays at **14:19 UTC**, plus manual runs. A weekly check allows for revisions between monthly editions. The workflow reads the public download without a key, validates its schema, registration numbers and row count, then tests an offline build before committing. A retrieval or validation failure leaves the earlier deployment in place. The separate schedule guard permits only this collector and itself. A successful collection triggers the Pages build through workflow_run.

The [source manifest](https://coolcode.ca/registrationcheck/data/status.json) distinguishes a successful HTTP retrieval from the publisher’s HTTP Last-Modified date and the dates printed on each row. It includes both original CSV and published data checksums. The [projected data](https://coolcode.ca/registrationcheck/data/registry.json) retains names, number, submitted website text, services, status, four registration dates and the foreign MSB indicator. Street addresses, phone numbers and incorporation identifiers are omitted. The importer strips outer whitespace and the labelled separator between the two source name fields. Nonexistent calendar dates in the source remain visible with an annotation.

## Expand or customize

Edit web/settings.json to change exampleNumbers or pageSize. Use complete FINTRAC registration numbers. The search and status filters always cover every row in the checked CSV. To inspect a previous file, open web/data/registry.json.gz and status.json at the same Git commit. Rebuilding does not advance source times. New statuses and structural changes require a collector and display review before deployment.

Run:

```sh
python3 scripts/refresh.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
```

The build otherwise works offline. Preview dist/ using python3 -m http.server --directory dist. Commit to main with both human Git email fields set to 911357+jsdyer@users.noreply.github.com. The Pages workflow runs browser checks before deployment. Set CHROMIUM_PATH to use an existing Chromium binary for local browser tests.
