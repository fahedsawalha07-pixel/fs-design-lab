SetFactory("OpenCASCADE");
// weldment-like test frame, mm: rectangle 1000 x 500 in z=100 plane (tubes 25.4 x 1.65), diagonal 20 x 1.25,
// a bent hoop (25.4 x 2.4) standing on the two front corners, with 90 mm bend radius
Function tube // args: x0,y0,z0, dx,dy,dz, ro, ri -> returns vol in t
  co = newv; Cylinder(co) = {x0,y0,z0, dx,dy,dz, ro};
  ci = newv; Cylinder(ci) = {x0,y0,z0, dx,dy,dz, ri};
  t = BooleanDifference{ Volume{co}; Delete; }{ Volume{ci}; Delete; };
Return
x0=0;y0=-250;z0=100;dx=1000;dy=0;dz=0;ro=12.7;ri=11.05; Call tube; t1=t;
x0=0;y0=250;z0=100;dx=1000;dy=0;dz=0; Call tube; t2=t;
// cross members stop at the rail outer surfaces (as in a weldment: butt against the rail)
x0=0;y0=-250+12.7;z0=100;dx=0;dy=500-25.4;dz=0; Call tube; t3=t;
x0=1000;y0=-250+12.7;z0=100;dx=0;dy=500-25.4;dz=0; Call tube; t4=t;
// diagonal 20 x 1.25 from (0,-250) to (1000,250), shortened by 20 mm each end
L=Sqrt(1000^2+500^2); ux=1000/L; uy=500/L;
x0=20*ux;y0=-250+20*uy;z0=100;dx=(L-40)*ux;dy=(L-40)*uy;dz=0;ro=10;ri=8.75; Call tube; t5=t;
// bent hoop at x=0: legs up from the rail tops, joined by a top bar with two 90 mm bends
p1=newp; Point(p1)={0,-250,100+12.7};
p2=newp; Point(p2)={0,-250,600-90};
p3=newp; Point(p3)={0,-250+90,600-90};
p4=newp; Point(p4)={0,-250+90,600};
p5=newp; Point(p5)={0,250-90,600};
p6=newp; Point(p6)={0,250-90,600-90};
p7=newp; Point(p7)={0,250,600-90};
p8=newp; Point(p8)={0,250,100+12.7};
l1=newl; Line(l1)={p1,p2}; a1=newl; Circle(a1)={p2,p3,p4}; l2=newl; Line(l2)={p4,p5}; a2=newl; Circle(a2)={p5,p6,p7}; l3=newl; Line(l3)={p7,p8};
w=newll; Wire(w)={l1,a1,l2,a2,l3};
c1=newl; Circle(c1)={0,-250,100+12.7,12.7}; c2=newl; Circle(c2)={0,-250,100+12.7,10.3};
ol=newll; Curve Loop(ol)={c1}; il=newll; Curve Loop(il)={c2}; s=news; Plane Surface(s)={ol,il};
h[]=Extrude { Surface{s}; } Using Wire {w};
Save "frame.step";
