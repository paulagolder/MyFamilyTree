# MyFamilyTree on the Geekom

How MyFamilyTree-Browser is set up on Paul's Geekom (started 2026-12-24). None of this is needed
to use it elsewhere: see the [README](../README.md).

- At **http://tree.localhost**, through Caddy, or from the menu: **MyFamilyTree** (in Office)
  opens it in a window of its own (Chrome in app mode).
- The family trees are Gramps 6's, in `~/.local/share/gramps/grampsdb`; the older ones there,
  not yet opened in Gramps 6, are still in Gramps 5's form. `~/.gramps/grampsdb` has Gramps 5.1's
  copies of the same trees, and isn't read.
- `~/Documents/MyFamilyTree` (the saved charts, their daily copies, the pictures and the GEDCOM
  files) is copied each night to maxone (`gitbackup/MyFamilyTree`) by the household's git
  backup, with this project's own mirror (`gitbackup/MyFamilyTree.git`, the remote `maxone`).

| File | What it is |
|---|---|
| `tree.caddy` | Caddy: `tree.localhost`, the Geekom only, linked as `~/web/caddy/tree.caddy` |
| `myfamilytree.service` | the user service `myfamilytree` that keeps `tree.py` running |
| `myfamilytree.desktop` | the menu's **MyFamilyTree** launcher, with `../myfamilytree.svg` as its icon |

Set up once:

    ln -s ~/Development/MyFamilyTree/geekom/tree.caddy ~/web/caddy/
    caddy reload --config /etc/caddy/Caddyfile
    systemctl --user enable --now ~/Development/MyFamilyTree/geekom/myfamilytree.service
    ln -s ~/Development/MyFamilyTree/geekom/myfamilytree.desktop ~/.local/share/applications/
