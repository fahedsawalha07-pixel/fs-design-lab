# FS preliminary design lab

A browser workbench for the GJU Formula Student team's preliminary car design, checked against FS Rules 2027 v1.0.

Sections: chassis beam-element FEA with lightening suggestions, double-wishbone suspension loads and geometry, component packaging with Percy and clash checks, a virtual wind tunnel (STL/OBJ body drag estimate plus vortex-lattice wings with ground effect), a material library, lessons learned and a rules sheet.

**Preliminary only.** Everything runs client-side with simplified physics. Confirm designs with the SES, full FEA and CFD or testing.

## Run locally
Any static file server, for example `npx http-server .` and open http://localhost:8080. No build step.

## Hosting
Served as-is by GitHub Pages (Settings › Pages › Deploy from branch `main`, folder `/`).

three.js r128 (MIT licence) is bundled in `vendor/`.
