# FluidX3D in FS Design Lab: altered version and its source

`FluidX3D.exe` in this folder is an ALTERED version of FluidX3D by Dr. Moritz Lehmann (https://github.com/ProjectPhysX/FluidX3D).
It is not the original FluidX3D, and the FS Design Lab authors did not write FluidX3D.

How it was built, so the altered source is public as the FluidX3D licence requires (clause 5):
1. Upstream FluidX3D at commit `abdc306b573c0869f638def4075667cec3826bd5`.
2. `src/setup.cpp` replaced by https://github.com/fahedsawalha07-pixel/fs-design-lab/blob/main/desktop/solvers/fluidx3d/setup.cpp
3. `src/defines.hpp` changed by https://github.com/fahedsawalha07-pixel/fs-design-lab/blob/main/desktop/solvers/fluidx3d/configure.js
4. Built with MSVC by https://github.com/fahedsawalha07-pixel/fs-design-lab/blob/main/.github/workflows/desktop.yml

FluidX3D is used under its own licence (LICENSE-FluidX3D.md): no commercial use, no military use, and no AI training on its source.
FS Design Lab is given away free of charge and must not be sold or offered as a paid service while it includes FluidX3D.
