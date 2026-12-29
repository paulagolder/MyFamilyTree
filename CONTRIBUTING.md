# Contributing to MyFamilyTree-Browser

Thank you for helping. The [Contributing](https://github.com/paulagolder/MyFamilyTree/wiki/Contributing)
page in the wiki has it all; in short:

- **Keep your family private.** Issues and pull requests are public: please don't attach your
  family tree, screenshots of your own charts, or names of living relatives. Show the problem
  with `docs/royal-cousins.ged`, a small GEDCOM file of invented people, or in words.
- **Reporting a problem:** say what you did, what you expected and what happened, with the
  details from **Info ▸ About ▸ Copy** (take out any folder names you'd rather not share). Check
  [Troubleshooting](https://github.com/paulagolder/MyFamilyTree/wiki/Troubleshooting) first.
- **Suggesting something:** say what the chart is for, as well as what you'd like it to do.
- **Changing the program:** open an issue first for anything large. Keep it private (nothing sent
  or fetched), read-only, free of anything to install beyond Python 3.8+, and in plain words.
  Run `node tests/stress.mjs 600 10` with the program running: it must report 0 for `twice`,
  `dead` and `errors`. [How it works](https://github.com/paulagolder/MyFamilyTree/wiki/How-it-works)
  explains the parts.

By sending a change, you agree it can be shared under the [MIT licence](LICENSE).
