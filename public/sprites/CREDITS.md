# Sprite credits and licences

Every PNG in this directory is third-party pixel art, used with thanks.

**These files are not covered by the MIT licence in the repository root.** That
licence applies to the source code of BooDays. Each sheet below keeps the terms
its original author set, and those terms are the authoritative ones — the
summaries here are a convenience, not a substitute. Follow the link before you
reuse anything.

Credit is optional under all of these terms. It is given here anyway.

| File | Pack | Author | Terms |
|---|---|---|---|
| `lantern-house.png` | [FREE Pixel Art Lantern Pack](https://karsiori.itch.io/free-pixel-art-lantern-pack) | karsiori | CC0 |
| `lantern-paper.png` | [FREE Pixel Art Lantern Pack](https://karsiori.itch.io/free-pixel-art-lantern-pack) | karsiori | CC0 |
| `critters-a.png` | [The Forest Series – Animal Pack](https://pidroudays.itch.io/the-forest-animal-pack) | PidrouDays | custom, see below |
| `critters-b.png` | [The Forest Series – Animal Pack](https://pidroudays.itch.io/the-forest-animal-pack) | PidrouDays | custom, see below |
| `scarecrow.png` | [The Forest Series – Character Pack 2](https://pidroudays.itch.io/theforestcharacterpack2) | PidrouDays | custom, see below |
| `ghosts.png` | [Tiny Foes – Free Sample](https://zzfadi.itch.io/tiny-foes-free-sample) | zzfadi | custom, see below |
| `slimes.png` | [Tiny Foes – Free Sample](https://zzfadi.itch.io/tiny-foes-free-sample) | zzfadi | custom, see below |
| `pumpkins.png` | [Tiny Foes – Free Sample](https://zzfadi.itch.io/tiny-foes-free-sample) | zzfadi | custom, see below |

## The terms, in summary

**karsiori — FREE Pixel Art Lantern Pack.** Released as CC0: usable for
anything, commercial or not, with credit welcome but not required. CC0 carries
no redistribution restriction, so these two sheets are unencumbered.

**PidrouDays — Animal Pack, Character Pack 2.** Free for personal and
commercial projects, and modification is permitted. Credit is appreciated but
not required; the author asks that it point to `pidroudays.itch.io`. The pack
pages ask that the assets not be redistributed or resold individually.

**zzfadi — Tiny Foes Free Sample.** Free for unlimited personal and commercial
games, and editing is permitted. Credit is appreciated but not required. The
pack page states the sprites themselves may not be resold or redistributed.

## A note on that redistribution clause

Six of the eight sheets come from packs whose terms ask that the art not be
redistributed on its own. Those clauses are aimed at people re-uploading or
reselling an asset pack, not at shipping sprites inside an application — which
is the use the same terms explicitly grant. BooDays uses them as part of an
app, free of charge, credited, and the sheets have been cropped and re-packed
rather than mirrored as the original downloads.

It is worth being clear-eyed about it anyway: a public git repository does let
someone fetch `ghosts.png` on its own, which is closer to the thing those
clauses discourage than a compiled binary would be. Two things keep that in
bounds, and both are deliberate:

1. The MIT licence is scoped to the code and explicitly does **not** relicense
   this directory, so the repository never purports to grant redistribution
   rights over this art that it does not hold.
2. This file names every author and links every source, so anyone who wants the
   art is sent to the author's page to get it on the author's terms.

If that trade is ever unwanted, the clean alternative is to drop the six
non-CC0 sheets from version control and have each deployment supply them
locally. `constants/sprites.ts` is the only file that would need to change.

## Sheets that were removed

`moon.png`, `flame.png` and `smoke.png` were once bundled here and have been
deleted. None of them could be traced to one of the packs above, and art whose
provenance cannot be established does not belong in a public repository.
`lantern-red.png` (karsiori, CC0) and `pumpkin-small.png` (PidrouDays,
[Character Pack](https://pidroudays.itch.io/theforestcharacterpack)) were
removed as unused rather than for any licensing reason.
