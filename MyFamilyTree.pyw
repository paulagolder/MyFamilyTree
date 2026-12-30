# MyFamilyTree.pyw - on Windows, double-click this to start MyFamilyTree-Browser: it opens in the
# browser, with no window of its own, and adds itself to the Start menu for next time.
import pathlib
import runpy

runpy.run_path(str(pathlib.Path(__file__).resolve().with_name("tree.py")), run_name="__main__")
