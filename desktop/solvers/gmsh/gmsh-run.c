/* SPDX-License-Identifier: GPL-2.0-or-later. Launcher for gmsh (GPL); not covered by the repository LICENSE. */
/* Tiny command-line front end for the gmsh shared library (gmsh-4.x.dll from the official gmsh wheel).
   gmshInitialize with run=1 behaves like the gmsh executable, e.g. gmsh-run script.geo -parse_and_exit */
#include <stdio.h>
#include "gmshc.h"
int main(int argc, char **argv) {
  int ierr = 0;
  gmshInitialize(argc, argv, 0, 1, &ierr);
  if (ierr) { fprintf(stderr, "gmsh failed (%d)\n", ierr); return 1; }
  gmshFinalize(&ierr);
  return ierr ? 1 : 0;
}
