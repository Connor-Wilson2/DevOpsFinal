# Warhammer 40,000 Collection Manager

A Node.js web app for organizing Warhammer 40,000 faction lists and their units.

## Requirements

- Node.js 20 or newer
- npm

## Run locally

From the repository root:

```sh
npm start
```

Open <http://localhost:3000>. Set `PORT` to use a different port. The server
listens on the local machine by default; set `HOST` only if you intentionally
want to expose it to another interface.

Faction lists and units are saved to
`code/WarhammerCollectionbuilder/data/collections.json`, created the first time
you make a change. The file is local application data and is not committed.

## Features

- Create and delete lists with a title, faction, and subfaction. Choose from
  dependent faction/subfaction dropdowns or enter custom values with “Other”.
- Add and remove units with a type, point value, model count, and optional
  comma-separated wargear options.
- See each list's total points.
- Keep your changes between restarts using a local JSON data file.

## Tests

```sh
npm test
```

The app uses Node.js built-in modules and does not require installing
third-party packages.
