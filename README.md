# FS preliminary design lab

A browser workbench for the GJU Formula Student team's preliminary car design, checked against FS Rules 2027 v1.0.

Sections: chassis beam-element FEA with lightening suggestions, double-wishbone suspension loads and geometry, component packaging with Percy and clash checks, a virtual wind tunnel (STL/OBJ body drag estimate plus vortex-lattice wings with ground effect), a material library, lessons learned and a rules sheet.

**Preliminary only.** Everything runs client-side with simplified physics. Confirm designs with the SES, full FEA and CFD or testing.

## Desktop app
A Windows app in [`desktop/`](desktop/README.md) wraps this site and adds CalculiX, gmsh, FluidX3D and OpenFOAM solvers, project files, shared team projects on private GitHub repos and auto-update. Download it from the [latest release](https://github.com/fahedsawalha07-pixel/fs-design-lab/releases/latest). The site loads `js/desktop.js`, which only adds a download link when it runs in a browser.

## Run locally
Any static file server, for example `npx http-server .` and open http://localhost:8080. No build step.

## Hosting
Served as-is by GitHub Pages (Settings › Pages › Deploy from branch `main`, folder `/`).

## Licence
Copyright (c) 2026 Fahed Sawalha. All rights reserved. You may use the website and the official desktop app, but you may not copy, modify, re-host or redistribute the code. See [LICENSE](LICENSE).

Third-party parts keep their own licences: three.js r128 in `vendor/` (MIT), Barlow fonts in `fonts/` (OFL), the FluidX3D setup in `desktop/solvers/fluidx3d/` (FluidX3D licence, non-commercial) and the gmsh launcher (GPL).
