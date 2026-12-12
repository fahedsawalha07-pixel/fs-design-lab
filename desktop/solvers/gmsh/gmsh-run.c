/* SPDX-License-Identifier: GPL-2.0-or-later. Launcher for gmsh (GPL); not covered by the repository LICENSE. */
/* Tiny command-line front end for the gmsh shared library (gmsh-4.x.dll from the official gmsh wheel).
   gmshInitialize with run=1 behaves like the gmsh executable, e.g. gmsh-run script.geo -parse_and_exit

   gmsh-run --frame-samples model.step
     Opens a STEP/IGES file and prints raw geometry samples for the frame importer (desktop/lib/frame.js):
       VERSION 1
       V <volume> <name>                                  a solid body and its name from the file ("-" if none)
       F <volume|0> <face> <type> <n_u> <n_v>             a face of that body (0 = face not in a body), then n_u*n_v lines
       P <u> <v> <x> <y> <z>                              samples on a regular grid of the face's parameter box
       C <curve> <type> <n>                               a curve that is not on any face (wireframe / 3D sketch), then n lines
       Q <t> <x> <y> <z>
     Units are whatever the file says, converted to mm by OpenCASCADE. The maths (axes, radii, joints) is done in JavaScript. */
#include <stdio.h>
#include <string.h>
#include "gmshc.h"

#define NU 7
#define NV 5
#define NC 9

static void face_samples(int vol, int tag) {
  int ierr = 0; char *type = NULL; double *mn = NULL, *mx = NULL; size_t nmn = 0, nmx = 0;
  gmshModelGetType(2, tag, &type, &ierr); if (ierr) return;
  gmshModelGetParametrizationBounds(2, tag, &mn, &nmn, &mx, &nmx, &ierr);
  if (ierr || nmn < 2 || nmx < 2) { gmshFree(type); return; }
  printf("F %d %d %s %d %d\n", vol, tag, type, NU, NV);
  for (int i = 0; i < NU; i++) for (int j = 0; j < NV; j++) {
    double uv[2] = { mn[0] + (mx[0] - mn[0]) * i / (NU - 1), mn[1] + (mx[1] - mn[1]) * j / (NV - 1) };
    double *xyz = NULL; size_t n = 0;
    gmshModelGetValue(2, tag, uv, 2, &xyz, &n, &ierr);
    if (!ierr && n == 3) printf("P %.9g %.9g %.9g %.9g %.9g\n", uv[0], uv[1], xyz[0], xyz[1], xyz[2]);
    else printf("P %.9g %.9g nan nan nan\n", uv[0], uv[1]);
    gmshFree(xyz);
  }
  gmshFree(type); gmshFree(mn); gmshFree(mx);
}

static int frame_samples(const char *file) {
  int ierr = 0;
  gmshOptionSetNumber("General.Terminal", 0, &ierr);
  { char unit[] = "MM"; gmshOptionSetString("Geometry.OCCTargetUnit", unit, &ierr); }
  gmshOpen(file, &ierr);
  if (ierr) { fprintf(stderr, "could not open %s\n", file); return 1; }
  printf("VERSION 1\n");
  int *vols = NULL; size_t nv = 0;
  gmshModelGetEntities(&vols, &nv, 3, &ierr);
  /* faces that belong to a body */
  static char seenFace[1 << 20]; memset(seenFace, 0, sizeof seenFace);
  for (size_t k = 0; k < nv; k += 2) {
    int vol = vols[k + 1]; int dt[2] = { 3, vol }; int *faces = NULL; size_t nf = 0;
    gmshModelGetBoundary(dt, 2, &faces, &nf, 0, 0, 0, &ierr);
    { char *name = NULL; gmshModelGetEntityName(3, vol, &name, &ierr); printf("V %d %s\n", vol, (!ierr && name && *name) ? name : "-"); gmshFree(name); ierr = 0; }
    for (size_t f = 0; f < nf; f += 2) { int tag = faces[f + 1] < 0 ? -faces[f + 1] : faces[f + 1];
      if (tag < (1 << 20)) seenFace[tag] = 1;
      face_samples(vol, tag); }
    gmshFree(faces);
  }
  gmshFree(vols);
  /* loose faces (surface bodies) */
  int *fs = NULL; size_t nfs = 0;
  gmshModelGetEntities(&fs, &nfs, 2, &ierr);
  static char seenCurve[1 << 20]; memset(seenCurve, 0, sizeof seenCurve);
  for (size_t k = 0; k < nfs; k += 2) {
    int tag = fs[k + 1];
    if (tag < (1 << 20) && !seenFace[tag]) face_samples(0, tag);
    int dt[2] = { 2, tag }; int *cs = NULL; size_t nc = 0;
    gmshModelGetBoundary(dt, 2, &cs, &nc, 0, 0, 0, &ierr);
    for (size_t c = 0; c < nc; c += 2) { int t = cs[c + 1] < 0 ? -cs[c + 1] : cs[c + 1]; if (t < (1 << 20)) seenCurve[t] = 1; }
    gmshFree(cs);
  }
  gmshFree(fs);
  /* loose curves (wireframe, 3D sketch) */
  int *cs = NULL; size_t ncs = 0;
  gmshModelGetEntities(&cs, &ncs, 1, &ierr);
  for (size_t k = 0; k < ncs; k += 2) {
    int tag = cs[k + 1]; if (tag < (1 << 20) && seenCurve[tag]) continue;
    char *type = NULL; double *mn = NULL, *mx = NULL; size_t a = 0, b = 0;
    gmshModelGetType(1, tag, &type, &ierr); if (ierr) continue;
    gmshModelGetParametrizationBounds(1, tag, &mn, &a, &mx, &b, &ierr);
    if (!ierr && a >= 1 && b >= 1) {
      printf("C %d %s %d\n", tag, type, NC);
      for (int i = 0; i < NC; i++) { double t = mn[0] + (mx[0] - mn[0]) * i / (NC - 1); double *xyz = NULL; size_t n = 0;
        gmshModelGetValue(1, tag, &t, 1, &xyz, &n, &ierr);
        if (!ierr && n == 3) printf("Q %.9g %.9g %.9g %.9g\n", t, xyz[0], xyz[1], xyz[2]); else printf("Q %.9g nan nan nan\n", t);
        gmshFree(xyz); }
    }
    gmshFree(type); gmshFree(mn); gmshFree(mx);
  }
  gmshFree(cs);
  printf("END\n");
  return 0;
}

int main(int argc, char **argv) {
  int ierr = 0;
  if (argc == 3 && strcmp(argv[1], "--frame-samples") == 0) {
    char *a0[] = { argv[0] };
    gmshInitialize(1, a0, 0, 0, &ierr);
    if (ierr) { fprintf(stderr, "gmsh failed (%d)\n", ierr); return 1; }
    int r = frame_samples(argv[2]);
    gmshFinalize(&ierr);
    return r;
  }
  gmshInitialize(argc, argv, 0, 1, &ierr);
  if (ierr) { fprintf(stderr, "gmsh failed (%d)\n", ierr); return 1; }
  gmshFinalize(&ierr);
  return ierr ? 1 : 0;
}
