# The Clarke Library

An illustrated catalog of my home and office library.

**Live page:** https://econchrisclarke.github.io/ClarkeLibrary/

![The Clarke Library front page](preview.png)

Tap a room, then a bookcase, then a shelf, to browse the books by their spines, or step from one bookcase to the next. Search by title or author from any page. On phones the house stands upright. Family members can sign in from the menu to add, move and edit books.

Book details come from photographs of the shelves and from library and publisher records. Anything not yet checked against the physical copy is highlighted in yellow on the book's card.

## How it works

The site has no server. The `main` branch holds the page. The `data` branch holds the library, and every edit is one commit there.

| Branch | File | What it holds |
|---|---|---|
| `data` | `library.json` | The catalog. Everyone can read it, and it can be edited directly (see `edit.py`) |
| `data` | `catalog.enc` | The same catalog plus the few things kept off the site, encrypted (AES-256-GCM). Where the two differ, `library.json` wins |
| `data` | `family.json` | The keys for reading and saving, encrypted with a key derived from the family password (PBKDF2-SHA-256, 1,000,000 rounds) |
| `main` | `store.js` | Encryption, saving, and merging when two people edit at once |
| `main` | `cottage.js`, `art.js` | The drawings: house, rooms, bookcases, books and trinkets |
| `main` | `looks.js` | Placing trinkets, changing how a book looks (boxes too), and framing a shelf photo |
| `main` | `move.js` | Next bookcase, the list of shelves, and putting books down |
| `main` | `camera.js` | The camera inside the page: photos, and reading ISBN bar codes |
| `main` | `desk.js` | Puts the open screen back after a phone has reloaded the page |
| `main` | `drag.js` | Carrying a book: drag it, or hold it until it lifts and tap where it goes |
| `main` | `app.js`, `ai.js`, `style.css`, `index.html` | The page itself |
| `main` | `edit.py` | Edits the catalog from the command line |
| `main` | `library.json` | A starting copy, used only if the `data` branch can't be reached |

`exceljs.min.js` is [ExcelJS](https://github.com/exceljs/exceljs) 4.4.0 (MIT license), used for the spreadsheet download. ISBN look-ups use [Open Library](https://openlibrary.org/).
