# Third-party software in the built files

| Package                                                    | Licence                                     | Used for                                          |
| ---------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------- |
| [lit](https://github.com/lit/lit)                          | BSD-3-Clause, Copyright (c) 2017 Google LLC | User interface                                    |
| [@mdi/js](https://github.com/Templarian/MaterialDesign-JS) | Apache-2.0, Pictogrammers                   | Icons                                             |
| [three.js](https://github.com/mrdoob/three.js) (`three`)   | MIT, Copyright © 2010-2026 three.js authors | 3D view, only when somebody opens it              |
| [pdf.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | Apache-2.0, Mozilla Foundation              | Reading PDF files, only when somebody imports one |

The full licence texts are in `LICENSES.txt`, in the `frontend` folder of the installed integration.

pdf.js brings some files of others. Their licences are next to them in the `pdfjs-*` folder:
Foxit fonts (BSD-3-Clause), Liberation fonts (SIL Open Font License 1.1), OpenJPEG (BSD-2-Clause),
the JBIG2 decoder of PDFium (BSD-3-Clause / Apache-2.0), qcms (MIT) and a colour profile (CC0).

The logos of apps on media players come from [Simple Icons](https://github.com/simple-icons/simple-icons) (CC0-1.0). They are marks
of their owners, who have nothing to do with this project. They only show which app is running.

The words in the logo and the banner are set in [Outfit](https://github.com/Outfitio/Outfit-Fonts) (SIL Open Font
License 1.1). The font itself is not part of this project.

The look of most themes comes from [NeonPlan 3D](https://github.com/Mastershort/neonplan3d) (MIT, Copyright (c) 2026
Mastershort): its colours, how strong its lines, lamps and shadows are, and the formula that makes one theme from
another. They are written again for this project, in `frontend/src/core/themes.ts` and `frontend/src/view3d/materials.ts`.

No icons, models, pictures or texts of other floor plan projects are used.
