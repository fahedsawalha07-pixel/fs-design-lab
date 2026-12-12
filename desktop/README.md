# FS Design Lab desktop app (Windows)

The website plus real solvers, project files and shared team projects. The website stays the quick tool; the app adds:

| Feature | How it works |
|---|---|
| **Projects** | A project is a folder: `project.json` (everything the site saves, plus run history), `models/` (STEP, IGES, STL), `results/` (run summaries, images). Autosaves as you work. |
| **Chassis FEA** | Re-solves the Chassis tab's frame with CalculiX quadratic pipe beams (B32R), using the exact loads and supports the quick solver used, and compares tube by tube. |
| **Part FEA** | Import a STEP/IGES part, click faces to fix and load, pick a material. gmsh makes a second-order tet mesh; CalculiX gives von Mises stress, safety factor, displacement and natural frequencies. |
| **Aero CFD** | FluidX3D (lattice Boltzmann LES on the GPU, moving ground, optional rotating wheels) for fast A/B runs; OpenFOAM v2412 (snappyHexMesh + simpleFoam k-ω SST, moving ground, optional half-car symmetry plane) in Docker or WSL for final checks. Reports drag, downforce, Cd·A, Cl·A, L/D and front/rear balance. |
| **Team projects** | Share a project as a private GitHub repository. Invite teammates by GitHub username; they accept inside the app. Every team save is a commit, so History can load any earlier version. Edits from different people are merged field by field; if two people change the same value, the person saving keeps theirs and is told. |
| **Auto-update** | Every push to `main` that touches the site or the app builds a new release (`.github/workflows/desktop.yml`). Installed apps download it on launch and install it on restart. |

## Solvers
- **CalculiX 2.24**: installed on first use from conda-forge through micromamba (about 90 MB).
- **gmsh 4.15.2**: installed on first use from the official gmsh wheel on PyPI (about 42 MB), run through the bundled `gmsh-run` launcher (`solvers/gmsh/gmsh-run.c`).
- **FluidX3D**: built by CI from upstream commit `abdc306` with our `solvers/fluidx3d/setup.cpp` and shipped in the installer. FluidX3D is free for education and non-commercial use only; this altered setup is published here as its licence requires (see `solvers/fluidx3d/LICENSE-FluidX3D.md`).
- **OpenFOAM v2412**: the official `opencfd/openfoam-default:2412` Docker image (about 2 GB, once), or OpenFOAM installed in WSL from dl.openfoam.com. Solver setup in the app checks for both and has install buttons.

## One-time setup for GitHub sign-in (recommended)
Without this, teammates sign in by pasting a personal access token. With it, they press "Sign in with GitHub" and type a short code.
1. GitHub › Settings › Developer settings › OAuth Apps › New OAuth App. Any homepage URL (the website is fine), any callback URL.
2. Tick **Enable Device Flow**, register, and copy the **Client ID** (it is public, not a secret).
3. Put it in `desktop/config.json` as `githubClientId` and push to main.

## Develop
```
cd desktop
npm install
npm start          # runs the live website files from the repo root
npm test           # unit tests; solver tests run when the tools are installed (see test/*.test.js)
```
Solver end-to-end tests: `CCX=/path/to/ccx GMSH=/path/to/gmsh node --test test/calculix.test.js`, and
`FSLAB_TOOLS_USERDATA=<userData with tools/> FSLAB_TOOLS_RESOURCES=<dir with fluidx3d/ and gmsh/> FSLAB_TEST_FLUIDX3D=1 FSLAB_TEST_OPENFOAM=1 node --test test/runs.test.js`.

## Release
Bump `major.minor` in `desktop/package.json` when you like; the patch number is the CI run number. Merging to main publishes the release. The first install shows a Windows SmartScreen warning because the installer is not code-signed (More info › Run anyway); updates install silently after that.
