"""Only the generic example is included in GitHub Pages."""

import core


def main():
    doc = core.read(core.HOME / "assets" / "example.json")
    core.materialize(doc)
    dest = core.HOME / "docs" / "index.html"
    dest.parent.mkdir(exist_ok=True)
    core.put(dest, core.view(doc, "demo"))
    print(dest)


if __name__ == "__main__":
    main()
