# Hyderabad room map

A 3D map for finding a PG, hostel or flat near your office in Hyderabad.

**Live: https://hyderabad-room-map.pages.dev**

![Night view of the map](deploy/public/preview.jpg)

Set your office, choose two-wheeler, cab, metro or walking, and pick how long you will commute.
Streets, areas and places within reach light up. You can filter by who it is for, room type,
monthly rent and what must be close by.

## Run it

No build step. Serve this folder with any static server:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

```
node deploy/build.mjs <new empty folder> https://<your-project>.pages.dev
npx wrangler pages deploy <new empty folder> --project-name <your-project>
```

## Good to know

- Travel times are estimates for the morning rush, not live traffic.
- Rents are published figures for an area, not the price of a particular PG.
- Listings come from open maps and may be wrong or closed. Call and visit before you pay.
- `data/` holds the built data files. The scripts that generated them are not in this repo.

## Fix a listing

Open an issue with the name of the place and what is wrong.

## Licences and credits

- Code: MIT, see [LICENSE](LICENSE).
- Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL) and
  [Overture Maps Foundation](https://docs.overturemaps.org/attribution/). The data is not covered by the MIT licence.
- [MapLibre GL JS](deploy/public/lib/maplibre-LICENSE.txt).

Built with Claude.
