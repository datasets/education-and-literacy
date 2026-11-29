# Provenance

All files were fetched on 2026-11-29 by `scripts/fetch.mjs` with the User-Agent `datahub-commons-refresh/1.0 (+https://github.com/datasets; hello@datahub.io)`. Every request was answered with HTTP 200 (one exploratory call to the indicator-definitions endpoint with `glossaryTerms=true&disaggregations=true` returned 502 and is not used; the indicator definitions come from the `indicatorMetadata` in each data response). The UIS Data API needs no key and documents no rate limit ("There is currently no rate limiting in place").

The terms were read before any data was downloaded (see Licence below).

| File | URL | sha256 (uncompressed) |
|---|---|---|
| `api/version.json` | https://api.uis.unesco.org/api/public/versions/default | `5ff6bbb7fbc952e31acc7b83717616cbf1defb84ab55ea3a25e27376d3684b3e` |
| `api/geounits.json` | https://api.uis.unesco.org/api/public/definitions/geounits?version=20261125-0771d5ca | `2c47d42f82b6c5b2227ac3b270a1bdcdd2da694d00b78c5477633256924c452c` |
| `api/<code>.json.gz` (49 files, gzipped) | `https://api.uis.unesco.org/api/public/data/indicators?indicator=<code>&start=1970&indicatorMetadata=true&version=20261125-0771d5ca` | each in `sources.json` |
| `terms-and-conditions.html` | https://databrowser.uis.unesco.org/terms-and-conditions | `82f9b9c7062b7c5ceee5cba766967c67a4ef7d35d86cbcf0690f88de1b179c07` |
| `api-openapi-schema.json` | https://api.uis.unesco.org/api/public/openapi/schema.json | `40dde238c823c25d56c1c99a2d758455337dbaad5a8c8831436ab8fc0de3877f` |

`archive/sources.json` lists every file of the latest fetch with its size and SHA-256 (of the uncompressed response) and the data version; each refresh replaces these files.

Notes:

- Data version `20261125-0771d5ca`, published 2026-11-25; the version endpoint gives the education theme's last update as 12/11/2026, "November 2026 Data Release". Requests pin this version, so the data cannot change between requests within a fetch.
- Each response holds every geo unit UIS has for the indicator (241 national, 226 regional units across 16 families). The build keeps the national units (countries and territories), the SDG regions, the UIS regions and the six World Bank income groups (names containing "income", excluding the IDA/IBRD lending groups and the "excluding high income" regional variants). It drops other families (MDG, UNICEF, ECA, ESCAP, GPE and others, plus the World Bank's geographic and lending groups).
- Values arrive as 32-bit floats (e.g. 48.61 as 48.61000061035156). The build writes the shortest decimal that rounds to the same 32-bit float, so no information is lost or added.
- UIS's magnitude codes (OpenAPI schema, `Magnitude`): "NIL – The value will be 0, and should be treated as NIL"; "NA – The value will be 0. This data point is NOT APPLICABLE"; "SUPP – The value will be BLANK ... SUPPRESSED by request of the submitting nation"; "LOWREL – The value will be NUMERIC. The data point is of LOW RELIABILITY"; "INCLUDED – The value will be BLANK"; "INCLUDES – The value will be NUMERIC". In this release all 8 LOWREL records carry the value 0 (e.g. CR.1.F, Jamaica, 2018), which UIS defines as numeric, not as a missing-value code. The build blanks the value for the 3,159 zero-valued NA records and, as an editorial quality exclusion, the eight zero-valued LOWREL records (and would blank SUPP and INCLUDED, which do not occur in this release), and keeps every magnitude code. The 98 NIL zeros stay numeric zero. NIL zeros are kept as 0. Qualifier codes (`Qualifier`): "NAT_EST – ... a NATIONAL ESTIMATE"; "UIS_EST – ... an ESTIMATE produced by the UNESCO INSTITUTE FOR STATISTICS".
- Build-time checks (fail the build): no duplicate geo/indicator/year; no negative values; no rate above 100% except gross enrolment ratios; the world out-of-school counts used in the README exist for 2000 and 2025. Consistency checks that the source fails are kept as published and listed in `consistency-notes.csv` (96 in this release): female or male out-of-school count above the both-sexes count (18), female plus male differing from the both-sexes count by more than 0.2% (32), both-sexes rate more than 1 point outside the female and male rates (44), and expenditure above 30% of GDP (2; these two rows are also flagged `expenditure_gt_30pct_gdp` in the `quality_flag` column of `education.csv`).
- The brief for this dataset expected UIS's older licence, CC BY-SA 3.0 IGO. The current terms page and API documentation both say CC BY-SA 4.0 International, and that is what this dataset uses.

## Licence

From the UIS Data Browser terms and conditions, https://databrowser.uis.unesco.org/terms-and-conditions (archived copy above), quoted verbatim:

> Permitted use
>
> The information available on this website has been posted with the intent that it be readily available for sharing and reproduction, in part or in whole, and by any means, without charge or further permission unless otherwise specified. The work of the UIS is licensed under the Creative Commons Attribution-ShareAlike 4.0 International license. To view a copy of this license, visit https://creativecommons.org/licenses/by-sa/4.0/
>
> In using UIS data you must give appropriate credit to the UIS using the following format: Source: (If appropriate "Adapted from") UNESCO Institute for Statistics (UIS), complete URL, date of extraction. [...]
>
> UIS databases are subject to updates and revisions on a regular basis. Therefore, it is important to include the date of extraction when citing UIS Data. Users are required to exercise due diligence in ensuring the accuracy of the materials reproduced.
>
> No association or endorsement
>
> The User may neither represent nor imply that the UIS Data Browser has participated in, approved, endorsed or otherwise supported his or her use or reproduction of the Material. The User may not claim any affiliation with the UIS Data Browser.

From the UIS Data API documentation (the OpenAPI schema's description, archived above), quoted verbatim:

> ## License
>
> The data is licensed under the [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) license.

The schema's `info.license` is "Creative Commons Attribution-ShareAlike 4.0 International License" and its `termsOfService` points to the terms page above. Nothing in the terms forbids scripted download, redistribution or commercial use; the API documentation invites programmatic access ("It allows users to efficiently retrieve data at regular intervals", Data Browser resources page).

We label the licence `CC-BY-SA-4.0` in `datapackage.json`. ShareAlike applies to this dataset and to adaptations of it; the README says so. Credit line used: "Source: Adapted from UNESCO Institute for Statistics (UIS), https://api.uis.unesco.org/api/public, extracted 2026-11-29." Changes made: subset of indicators and geo units, reshaped to one long table, float values written as shortest decimals, placeholder zeros blanked, aggregates flagged. The README states that DataHub is not affiliated with or endorsed by UIS.
