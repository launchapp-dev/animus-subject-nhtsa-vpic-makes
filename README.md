# animus-subject-nhtsa-vpic-makes

Animus subject backend for NHTSA vPIC vehicle make metadata.

The plugin queries the public NHTSA vPIC Vehicles API, maps makes into `nhtsa.vpic_make` subjects, and supports detail lookups by make ID with vehicle type enrichment. List results use the `GetAllMakes` endpoint and local filtering by status, assignee, labels, make name, search text, and update time.

## Configuration

All settings are optional.

| Environment variable | Description |
| --- | --- |
| `NHTSA_VPIC_API_URL` | NHTSA vPIC Vehicles API base URL. Defaults to `https://vpic.nhtsa.dot.gov/api/vehicles`. |
| `NHTSA_VPIC_OFFSET` | Local make list offset. Defaults to `0`. |
| `NHTSA_VPIC_LIMIT` | Maximum makes to return, 1-1000. Defaults to `100`. |
| `NHTSA_VPIC_NAME` | Local make name filter applied after fetch, such as `Aston`. |
| `NHTSA_VPIC_LOCAL_QUERY` | Local text query applied to make IDs, make names, and fetched vehicle type names. |

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```

## Install

```bash
animus plugin install launchapp-dev/animus-subject-nhtsa-vpic-makes
```
