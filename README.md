# Registration Check

[Search the Canadian MSB registry](https://coolcode.ca/registrationcheck/) by FINTRAC registration number, legal name, operating name or submitted website. The result includes FINTRAC’s exact status and its registration, expiry, cessation and revocation dates where supplied.

Previous and Next move through distinct public IDs in the current results. A FINTRAC number can cover several source rows. Select Compare this ID in the details panel or the corresponding checkbox in the list. The two controls share the same selection.

<!-- coolcode:guide -->
Search Wise across both registers. Filter by regulator and open the official record to distinguish applications, registrations, refusals and revocations. Select Compare beside two results. See which legal or operating names matched, then check the two IDs and source dates. A dated link opens the latest copy and flags a different check date. Each status applies to its own record. The withdrawal guide explains where to look for the sender of a bank deposit. FINTRAC lists businesses and services without identifying individual payments or endorsing a provider.
<!-- /coolcode:guide -->

## Using a record

The [source guide](https://coolcode.ca/registrationcheck/guide/) includes a worked example. Open [M15193392](https://coolcode.ca/registrationcheck/#msb=M15193392) to compare the legal and operating names with its website and published dates. Search partial names or exact numbers. Website searches compare the whole hostname and treat a leading www. as optional. A website match cannot authenticate a message or establish control of a domain. Submitted sites appear as text. Queries and selected records stay in the browser. A single-record link carries the public registration number or Bank record identifier. The optional two-record link also includes the respective UTC check dates. It reopens the latest snapshot and identifies missing records or a change of date. Changes within the same day may not be detected. Keep a separate copy for an exact historical record. A Bank account ID identifies a published entry and is distinct from an MSB number.

FINTRAC’s [register and status definitions](https://fintrac-canafe.canada.ca/msb-esm/reg-eng) identify four statuses. Always display the status FINTRAC supplies. A registered business may have a printed expiry date before the file’s modification date. The public export supplies no renewal history for an individual registration. Some registration numbers appear on multiple rows, sometimes with different statuses. Record details retain every row under a selected number. An empty search result cannot establish a registration violation.

The [withdrawal guide](https://coolcode.ca/registrationcheck/guide/#withdrawal) rebuilds its PayPal example from every exact legal-name match in the saved edition. Details link other numbers across all statuses using trimmed, case-insensitive legal names. Review the agreement link and example name when updating the guide. Never infer succession from matching names.

## Bank of Canada payment providers

The [registered list](https://www.bankofcanada.ca/regulatory-oversight/retail-payments/psp-registry/), [applicants](https://www.bankofcanada.ca/regulatory-oversight/retail-payments/list-of-applicants/) and [refusals and revocations](https://www.bankofcanada.ca/regulatory-oversight/retail-payments/refused-or-revoked-registrations/) use the same [public account file](https://www.bankofcanada.ca/rps-api/cif2/accounts/list). CoolCode selects and reformats fields under the [Bank’s terms](https://www.bankofcanada.ca/terms/). This independent site has no Bank endorsement. Check the linked record for decisions and changes.

Search English and French legal names and the main trade name. Each Bank result links by its own public account ID. Matching a name across registers cannot prove corporate identity. A listed application is pending. A revoked record may retain its original registration date. The Bank indicator directs readers to the source for details. A registration alone gives no assurance of deposit protection.

The existing Monday Action checks both sources. The compressed snapshot and manifest each include a separate `bank` section. If one source fails validation or download, its previous rows and successful date stay in place with a visible warning. If both fail, publication stops. The top-level check date continues to describe FINTRAC.

## Source and schedule

FINTRAC publishes its [English CSV](https://fintrac-canafe.canada.ca/msb-esm/reg-eng.csv) monthly. The [federal open data catalogue](https://open.canada.ca/data/en/dataset/8beacccf-3b54-4d12-9cf7-24e2ada90a83) documents the source and reuse under the Open Government Licence – Canada. The collector checks Mondays at **14:19 UTC**, plus manual runs. A weekly check allows for revisions between monthly editions. The workflow reads the public download without a key, validates its schema, registration numbers and row count, then tests an offline build before committing. The separate schedule guard permits only this collector and itself. A successful collection triggers the Pages build through workflow_run.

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
