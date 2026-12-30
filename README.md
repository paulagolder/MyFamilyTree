# MyFamilyTree-Browser

**Are you in touch with your great-grandfather's second wife's granddaughter?**
Would you like to show her exactly how you're related, on one clear chart?

MyFamilyTree-Browser draws the part of a family tree you want to show: a person, the families
around them, and the route that connects two people, whether through a second marriage, cousins
who married or a line that goes up before it comes down. You choose who's on the chart, and
it draws a box for each person with their name and dates, and lines to their husbands, wives
and children.

![Queen Elizabeth II and Prince Philip, related through Queen Victoria and through Christian IX of Denmark](docs/related-twice.png)

*Queen Elizabeth II and Prince Philip were related twice: third cousins, both great-great-grandchildren
of Queen Victoria (Elizabeth through King Edward VII, Philip through Princess Alice), and second
cousins once removed through King Christian IX of Denmark, whose children Queen Alexandra and King
George I of Greece were Elizabeth's great-grandmother and Philip's grandfather. The chart is drawn
from [`docs/royal-cousins.ged`](docs/royal-cousins.ged), an example GEDCOM file to try it with; the
[wiki](https://github.com/paulagolder/MyFamilyTree/wiki) shows how, step by step.*

## Your family stays with you

**Your family tree never leaves your computer.** MyFamilyTree-Browser runs entirely on your own
machine: there is no account to create, nothing is uploaded, and nothing is shared over the
internet. It shows its pages only to your own computer, not to anyone else, not even to other
devices on your home network. The charts you save, the pictures and the PDFs are ordinary files
in a folder of your own.

And it only ever **reads** your family tree: it never changes it. Keep your research in the
program you already use, and use MyFamilyTree-Browser to show it.

## Where the family tree comes from

- **Gramps:** it reads your Gramps family trees directly (Gramps 5.2 and 6, and 5.1 trees kept
  in SQLite). It finds them itself, in the folder your newest Gramps uses, including one you
  chose in Gramps's Preferences, on Linux, Windows or a Mac.
- **Any other program, by GEDCOM:** Ancestry, Family Tree Maker, RootsMagic, Family Historian,
  MyHeritage and almost every other family history program can export a GEDCOM (`.ged`) file.
  Put one in the GEDCOM folder (`Documents/MyFamilyTree/GEDCOM`) and it's listed with the rest,
  with no need for the program that made it.

If your trees are somewhere else, say where in `Documents/MyFamilyTree/settings.json`; either
line can be left out:

```json
{
  "gramps": "/path/to/the/folder/of/Gramps/trees",
  "gedcom": "/path/to/a/folder/of/GEDCOM/files"
}
```

`"gramps"` can also be a list of folders. **Info ▸ About** shows which folders are being read
and how they were found.

## What you can do

- Start from anyone, the **key person**, and open their family downwards one family at a time.
- Press **▲** on a box to add that person's parents above them, and keep going up and across to
  reach the relative you want.
- Leave out anyone who isn't needed, so the chart tells one story clearly.
- Give the chart a title and a few lines of commentary, and pick out people in colour.
- **Save** charts by name to come back to, keep them as a **picture** (PNG), or **print** them
  or save them as a PDF.

## What it needs

**Python 3.8 or later** (nothing else to install) and a web browser.

- **Linux:** Python is already there.
- **Mac:** Python is usually there; the first time you use it, the Mac may offer to install its
  "command line developer tools", which include it. Say yes, or install it from
  [python.org](https://www.python.org/downloads/).
- **Windows:** install it from [python.org](https://www.python.org/downloads/) (the big yellow
  button), and tick **Add python.exe to PATH** on the installer's first page.

## Downloading and starting it

1. **Download it:** on this page, press the green **Code** button, then **Download ZIP**
   (or [download the ZIP here](https://github.com/paulagolder/MyFamilyTree/archive/refs/heads/main.zip)).
   Unzip it, and put the folder, `MyFamilyTree-main`, wherever you'd like to keep it.
2. **Start it the first time:**
   - **Windows:** double-click **`MyFamilyTree.pyw`** in the folder.
   - **Mac:** double-click **`MyFamilyTree.command`**. The Mac may say it can't check who it's
     from: click **Done**, then in **System Settings ▸ Privacy & Security** press **Open
     Anyway**, and double-click it again (on older Macs, right-click it and choose **Open**). A
     Terminal window opens; it can be closed.
   - **Linux:** right-click in the folder, choose **Open in Terminal**, type `python3 tree.py` and
     press Enter.

   It opens in your web browser.
3. **From then on, start it from your menu of programs:** it puts **MyFamilyTree** there itself
   the first time (the Start menu on Windows, Applications on a Mac, the applications menu on
   Linux). Starting it while it's already running just opens the page again.

To stop it, choose **Info ▸ Stop MyFamilyTree-Browser** on the page; otherwise it keeps running
quietly, ready, until you log off or turn the computer off.

Your saved charts and pictures are kept in `Documents/MyFamilyTree`, made the first time it
starts, with a `GEDCOM` folder inside it for GEDCOM files. **Info ▸ About** on the page shows
which folders it reads.

To update it, download it again and put the new folder in place of the old one, under the same
name: the menu entry carries on as before. (If you put it somewhere else, start it once from the
new folder as in step 2, and the menu entry moves to it.) If you know git,
`git clone https://github.com/paulagolder/MyFamilyTree.git` does step 1, and `git pull` brings it
up to date later. `python3 tree.py` in a terminal (`py tree.py` on Windows) starts it too, and
shows what it's doing; `--no-browser` starts it without opening the page.

To try it without a tree of your own, copy [`docs/royal-cousins.ged`](docs/royal-cousins.ged)
into `Documents/MyFamilyTree/GEDCOM` and choose it as the family tree.

[`geekom/`](geekom/README.md) is how it's set up on the computer it was written on, to start
by itself when the computer starts (Linux, with Caddy and systemd), if that's a help.

## Using it

- **Family tree:** which of Gramps's trees, or which GEDCOM file in `~/Documents/MyFamilyTree/GEDCOM`.
- **Key person:** type part of a name and pick the person the chart is about, the **key person**: their
  box is picked out in green (a border and a pale shading), unless chosen otherwise, and the title names them. The chart is
  a selection of the key person's family, upwards, sideways and downwards. A new chart shows the key person,
  their husbands or wives, and a box for each family's children (▾ 3 children): click it to show
  the children, each with their own families' boxes, and so on down. The little ⌄ on the line
  under a couple folds their children up again. The chart is a network around the key person:
  cutting a family's line leaves out whatever is then cut off from them, so the mark points the
  way that goes. Where the key person is down through one of the children, it's a ⌃: it leaves out
  the parents and the rest of their family, and the chart starts from the child. Under added
  parents, a ⌃ leaves out the parents, and, if the key person is up through them, a ⌄ leaves out the
  child's side instead. **Show descendants of key person** opens every
  family down from them (not a husband's or wife's other families). **Clear back to key person**
  starts again from the key person alone, forgetting everything opened, added, left out or moved
  (a family opened again otherwise shows its children as they were left); the title, commentary
  and colours stay.
  The **▲** on the top edge of a box in the top row (if Gramps has their parents) adds their
  parents above them, both of them, with their family open, so their brothers and sisters show
  too. Crossing out one of two parents leaves out just them: the line comes down from the other
  parent's box, and they go in the small +1 box on its corner, to bring back. Crossing out the one
  parent left takes away their generation and any above it. The families between the key person and
  the ancestors shown have a ⌃ (see above). Anyone else whose parents aren't on the chart (a husband or
  wife, or parents added this way) has a ▲ too: it adds just their parents above them, in a row
  above the top if need be, with the line down to them running a little lower than the others.
  The cross on an added parent leaves out just them (and any parents added above them). Their
  other children have a ▾ box, as any family's: they come in beside the child, in order of birth. Everyone has one box, wherever they come onto the
  chart: a child whose parents' family is already there joins it (the line to their box), a brother
  or sister on the chart already (or married to someone who is) has the line to that box, and a
  husband, wife or partner already on the chart isn't drawn again. A parent added for two children by
  different partners (a mother with a child before her marriage) shows once: the other partner
  beside them, that family's line from between the two, the other child's straight down from the
  parent's box (or the husband's or wife's, if they were added as one). **Double-click** or **right-click** anyone on the chart for a small menu: **Make
  them the key person**, **Swap places with** their husband or wife, and **Highlight**: their box
  picked out with a border and a pale shading, in green, blue, red, gold, purple or grey, or none
  (×). The key person's is green unless chosen otherwise; with none, the screen still shows them
  by a dashed green border (not on the picture or print). All kept with the chart.
  A husband's or wife's other families show beside them: the other partner in their own box,
  with the children's line from between the two, or, if the other parent isn't known, the
  children's line straight down from the husband's or wife's box.
  Cousins who married show once, as a couple: the line from the other side of the family runs
  across to the box of the one shown beside their husband or wife.
  Each couple then slides sideways (keeping the order and spacing) to where the lines across
  to their parents and children are shortest, so such a couple settles between their families.
  Children are in order of birth, left to right, across all their parents' families (each family
  by its eldest child). A husband or wife goes on the side that keeps that order (one with no
  children on the emptier side), else the husband on the left; with more, the first on the left.
  A cousin who married moves to the end of their brothers and sisters nearest the other family,
  their husband or wife beside them on that side. A husband or wife further out than the one
  beside the person is joined to them by a line over the top of the boxes.
- **Narrow boxes:** a chart wider than about 8 boxes is laid out again with narrower boxes
  (120 wide, not 180): forenames above the surname and just the years, 1866–1941.
- **Moving boxes:** drag a box sideways to move that couple, as far as its neighbours let it
  (dragged more than halfway past a neighbour from another family, it goes the other side of
  them; brothers and sisters stay in order of birth); hold Shift to move everyone below them too. Rows stay where they are. The moves are kept
  with the chart (as how far each couple was moved from where it was put); **Reset positions**
  puts everyone back.
- **Lines that need moving:** where families' lines to their children would run along each other,
  they take turns a little higher and lower. One that still runs through someone's box, through
  another couple's line or along another family's line, so the children could be taken for someone
  else's, is dashed in red on the screen (not on the picture or the print), and the count at the
  top says how many: drag a couple sideways until it turns grey. A family's child already on the
  chart beside their husband or wife (cousins who married) has a line from them to that box,
  however that family came onto the chart.
- **Title and commentary:** the chart's title is "The family of" the key person until it's
  written differently (an empty field goes back to that); a commentary can go below the chart (none
  at first). Both are in a little Markdown, as in a README: `*italic*`, `**bold**`, a blank line
  between paragraphs, `# ` a heading, `- ` a list; anything else stays as typed. Each has a size
  (small, normal, large) and goes on the left or centred. The title wraps if it's longer than the
  chart is wide (the chart moves down for it); the commentary is as wide as the chart but no more
  than 600 across. **Show the source at the foot** (ticked at first) shows the footnote. All of it
  is kept with the chart, and is on the picture and the print.
- **Saved charts:** pick a chart saved earlier to bring it back, just as it was saved.
- **Husbands and wives** are always shown beside each person; the cross on one leaves them out.
  Every box is white: who counts as family depends on the chart.
- **On the chart:** the little cross on the corner of a box (anyone but the key person) leaves
  out that person and their descendants; on a husband or wife, it leaves out them and the
  children they had together. A small dashed box with a number (+2) shows how many were left
  out: children beside the ⌄ under their parents, husbands or wives on the top left corner of the
  person's box. Click it for a list, and click a name to bring them back. These controls sit in
  the spaces between the boxes, so the chart on the screen is laid out just as the picture and
  the print, which leave them out.
- **−, Fit, +** size the chart on the screen; **Save picture** keeps a PNG of it in
  `~/Documents/MyFamilyTree/pictures`, named after the chart; **Print** prints the chart alone,
  landscape (or to a PDF, from the print window). A faint footnote on the chart names the Gramps
  family tree and the day it was read from it (extracted), unless it's turned off.
- **Info:** **Help** (F1, from `help.txt`) and **About** (the version, the folders, Copy).

- **Save this chart as:** give it a name and Save; saving again under that name replaces it.
  Below, it says when it was saved, or that it has changed since. **Delete this saved chart**
  removes it from the list.

What it makes is kept in **`~/Documents/MyFamilyTree`** (not in git, and never in Gramps), so
any browser finds it: the saved charts in `charts.json`, a copy of them as they were before each
day's first change in `backups/` (60 days kept), the pictures in `pictures/`, the GEDCOM files
in `GEDCOM/` and any `settings.json`. The chart as it is now is also remembered in the browser
for the next visit. A change made in Gramps shows when the page is
reloaded, even with Gramps still open.

## How it works

| What | Where |
|---|---|
| `tree.py` | reads Gramps's trees and GEDCOM files (only ever reading), keeps the saved charts and pictures, and serves the page, on port 9505, opening it in the browser; the first time, puts itself in the menu of programs (`add_to_menu()`); its `VERSION` is what About shows |
| `MyFamilyTree.pyw`, `MyFamilyTree.command` | start `tree.py` with a double-click, on Windows and on a Mac |
| `help.txt` | the Help: `# ` a heading, `- ` an item in a list |
| `index.html`, `tree.css`, `tree.js` | the page: choosing, and drawing the chart (SVG); `tree.css` has its colours, light and dark |
| `myfamilytree.svg`, `.ico`, `.icns` | its icon, and the same for Windows and the Mac |
| `docs/` | the README's picture, and `royal-cousins.ged`, the example it's drawn from |
| `geekom/` | how it's set up on Paul's Geekom: Caddy, a systemd user service and a menu launcher |
| `tests/stress.mjs`, `tests/stress.js` | the stress test (below) |

The folder of Gramps's trees is `settings.json`'s `"gramps"` if it has one; else the folder the
newest Gramps uses, as its `gramps.ini` says (the one with the highest version, `gramps60/`
before `gramps51/`, looked for in `~/.config/gramps`, `~/.gramps`, `%APPDATA%\gramps`,
`%LOCALAPPDATA%\gramps`, `~/Library/Application Support/gramps`, Flatpak's and Snap's, and
`$GRAMPSHOME`): its `path=` in `[database]`, as chosen in its Preferences, or commented out
(`;;path=`) as Gramps's own; else the first of the usual places that's there. Only one folder is
found, so the old copies Gramps 6 made its trees from (in Gramps 5.1's folder) aren't listed
twice. Each tree is in `<that folder>/<id>/`: its name in `name.txt`, and
`sqlite.db` with a table each for people, families and events, each record as JSON. A tree
Gramps 6 hasn't opened yet still has its
records as Gramps 5 kept them, pickled; they're read too, as plain data only, never changed. A birth is
the event Gramps marks as the birth, else a baptism or christening (`bap.`, `chr.`); a death,
else a burial (`bur.`). Dates read as Gramps has them: `abt.`, `bef.`, `aft.`, ranges, or
their own text.

A GEDCOM file (any family history program's export: Ancestry, Family Tree Maker, RootsMagic,
Family Historian, Gramps and so on) put in `~/Documents/MyFamilyTree/GEDCOM` is listed with the
trees, by its file name, and read the same way without the program that made it: each person
(`INDI`) with their name, gender, birth (`BIRT`, else `BAPM` or `CHR`), death (`DEAT`, else
`BURI`), own families (`FAMS`) and parents' family (`FAMC`), and each family (`FAM`) with its
husband, wife, children in the file's order and marriage (`MARR`); a link one side has and the
other lacks counts. Everything else, sources, notes, places and programs' own tags, is passed
over. The file's own numbers (`@I12@`, without the @s) stand for the people, so saved charts hold
across exports only if the program keeps them (Gramps and Ancestry do). Dates are read as GEDCOM
writes them (`3 MAR 1923`, `ABT`, `BEF`, `AFT`, `EST`, `CAL`, `BET … AND`, `FROM … TO`) and as
programs and people stretch it (`abt 1841`, `January 1850`, `1st July 1795`, `aug 30 1842`); one it
can't read, such as `14/08/1763` (day or month first?), shows as written. GEDCOM 5.5, 5.5.1 and 7
(FamilySearch's) are all read, with their calendars (`@#DJULIAN@`, `JULIAN`); a zipped GEDZIP
(`.gdz`) isn't. The character set is
UTF-8, UTF-16, ANSEL (old files: its accents put onto their letters) or Windows's. A file is read
once and kept until it changes (about 40 ms for 1,000 people). A Gramps tree exported by Gramps
as GEDCOM gives the same people, dates and families as the tree read directly.

## Licence

MIT: free for anyone to use, change and share, as [LICENSE](LICENSE) says.

## Contributing

Problems, ideas and changes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Please keep your
own family out of issues and pull requests: they're public.

## Stress test

    node tests/stress.mjs [per tree] [rounds]

Starts a headless Chrome, opens the page (http://localhost:9505, or `PAGE=…` for another address), and in every family tree (Gramps's and GEDCOM files) draws charts about
people picked at random (40 a tree at first), some with every family below them opened; then,
for a few rounds (4), it presses each ▲ in turn and opens some of the families that came in. It
counts anyone drawn in two boxes, a ▲ that did nothing, and a chart that failed to draw, and
prints a few of each with the chart's state. Nothing is saved, in the charts or in Gramps. It
exits 1 if it found any. `node tests/stress.mjs 600 10` is the thorough run (about 10 seconds). It
needs Node 22 or later and Chrome, and uses port 9333.
