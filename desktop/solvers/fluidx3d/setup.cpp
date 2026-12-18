// FS Design Lab: FluidX3D setup for car aero runs.
// ALTERED SOURCE: this file replaces src/setup.cpp of FluidX3D (https://github.com/ProjectPhysX/FluidX3D,
// Copyright (c) 2022-2026 Dr. Moritz Lehmann). It is not the original FluidX3D setup. FluidX3D is used here for
// education under its licence (non-commercial, non-military); see LICENSE-FluidX3D.md next to this file.
//
// Usage: set the environment variable FSLAB_JOB to the job file path, then run FluidX3D (command-line arguments are
// reserved by FluidX3D for GPU device IDs).
// The job file is written by the desktop app. The STL files it names are already in the canonical frame:
// metres, flow along +x (car nose at the smallest x), z up, ground plane at z = 0, car centred on y = 0.
// Output, written next to the job file: forces.csv, frames/<view>/image-*.png, done.txt
#ifdef _MSC_VER
#define _CRT_SECURE_NO_WARNINGS // getenv is fine here; MSVC /sdl would turn its deprecation warning into an error
#endif
#include "setup.hpp"
#include <fstream>
#include <map>

static std::map<string, string> fs_read_job(const string& path) {
	std::map<string, string> kv;
	std::ifstream f(path);
	string line;
	while(std::getline(f, line)) {
		if(line.empty()||line[0]=='#') continue;
		const size_t e = line.find('=');
		if(e==string::npos) continue;
		string k = line.substr(0, e), v = line.substr(e+1);
		while(!k.empty()&&(k.back()==' '||k.back()=='\t')) k.pop_back();
		while(!v.empty()&&(v.front()==' '||v.front()=='\t')) v.erase(0, 1);
		while(!v.empty()&&(v.back()=='\r'||v.back()==' ')) v.pop_back();
		kv[k] = v;
	}
	return kv;
}
static float fs_f(std::map<string, string>& kv, const string& k, const float d) { return kv.count(k) ? (float)atof(kv[k].c_str()) : d; }
static string fs_s(std::map<string, string>& kv, const string& k) { return kv.count(k) ? kv[k] : string(""); }

void main_setup() { // FS Design Lab car run; required extensions in defines.hpp: FP16S, FORCE_FIELD, EQUILIBRIUM_BOUNDARIES, MOVING_BOUNDARIES, SUBGRID, GRAPHICS
	const char* job_env = getenv("FSLAB_JOB");
	if(job_env==nullptr) { print_error("FS Design Lab: set FSLAB_JOB to the job file path."); }
	const string job = string(job_env);
	string dir = job.substr(0, job.find_last_of("/\\")+1u);
	std::map<string, string> kv = fs_read_job(job);
	// ---------------------------------------------------------------- job parameters (SI units) ----------------------------------------------------------------
	const string body_stl = fs_s(kv, "body_stl"), front_stl = fs_s(kv, "front_wheels_stl"), rear_stl = fs_s(kv, "rear_wheels_stl");
	const float si_u = fs_f(kv, "speed", 16.7f); // m/s
	const float si_rho = fs_f(kv, "rho", 1.15f), si_nu = fs_f(kv, "nu", 1.6E-5f);
	const float car_xmin = fs_f(kv, "car_xmin", 0.0f), car_xmax = fs_f(kv, "car_xmax", 3.0f); // m, from the STL bounds
	const float car_wid = fs_f(kv, "car_width", 1.45f), car_hgt = fs_f(kv, "car_height", 1.2f);
	const float up = fs_f(kv, "upstream", 1.0f), down = fs_f(kv, "downstream", 2.5f), side = fs_f(kv, "side", 1.0f), top = fs_f(kv, "top", 1.5f); // in car lengths
	uint memory = (uint)fs_f(kv, "vram_mb", 3000.0f);
	{ // Fit the grid to the GPU: the DDF buffer fi is the largest single allocation, and OpenCL caps one allocation at
	  // CL_DEVICE_MAX_MEM_ALLOC_SIZE (often 1/4 of VRAM on Nvidia). FluidX3D's auto-selection picks the fastest device.
#if defined(D2Q9)
		const double fi_bytes_per_cell = 9.0*(double)sizeof(fpxx);
#elif defined(D3Q15)
		const double fi_bytes_per_cell = 15.0*(double)sizeof(fpxx);
#elif defined(D3Q27)
		const double fi_bytes_per_cell = 27.0*(double)sizeof(fpxx);
#else
		const double fi_bytes_per_cell = 19.0*(double)sizeof(fpxx);
#endif
		const Device_Info d = select_device_with_most_flops(get_devices(false));
		const uint cap_buffer = (uint)(0.95*(double)d.max_global_buffer*(double)bytes_per_cell_device()/fi_bytes_per_cell); // MB
		const uint cap_total = (uint)(0.85*(double)d.memory); // MB, leave room for graphics and the driver
		const uint cap = min(cap_buffer, cap_total);
		if(cap>0u && memory>cap) {
			print_info("FSLAB memory lowered from "+to_string(memory)+" to "+to_string(cap)+" MB to fit the GPU");
			memory = cap;
		}
	}
	const float flowthroughs = fs_f(kv, "flowthroughs", 4.0f); // simulated time in car lengths travelled
	const uint frames = (uint)fs_f(kv, "frames", 6.0f);
	const float ref_x = fs_f(kv, "front_axle_x", car_xmin+0.6f), wheelbase = fs_f(kv, "wheelbase", 1.55f);
	const float lbm_u = 0.075f;
	const float car_len = car_xmax-car_xmin;
	// ---------------------------------------------------------------- box and units ----------------------------------------------------------------
	const float si_Lx = car_len*(1.0f+up+down), si_Ly = car_wid+2.0f*side*car_len, si_Lz = car_hgt+top*car_len;
	const uint3 lbm_N = resolution(float3(si_Lx, si_Ly, si_Lz), memory);
	const float dx = si_Lx/(float)lbm_N.x; // m per cell
	units.set_m_kg_s(car_len/dx, lbm_u, 1.0f, car_len, si_u, si_rho);
	const float lbm_nu = units.nu(si_nu);
	const ulong lbm_T = units.t(flowthroughs*car_len/si_u);
	print_info("FSLAB grid "+to_string(lbm_N.x)+" x "+to_string(lbm_N.y)+" x "+to_string(lbm_N.z)+", cell "+to_string(dx*1000.0f, 1u)+" mm, Re "+to_string(to_uint(units.si_Re(car_len, si_u, si_nu)))+", steps "+to_string(lbm_T));
	LBM lbm(lbm_N, lbm_nu);
	// ---------------------------------------------------------------- geometry ----------------------------------------------------------------
	// map SI (x,y,z) to lattice: x0 = upstream gap, y centred, z = 1 cell above the moving floor
	const float s = 1.0f/dx;
	const float3 off = float3(up*car_len*s-car_xmin*s, 0.5f*(float)lbm_N.y, 1.0f);
	Mesh* body = read_stl(dir+body_stl, s, float3x3(1.0f), off);
	lbm.voxelize_mesh_on_device(body, TYPE_S|TYPE_X);
	// The ground moves +x (with the air), so the contact patch must move +x too. FluidX3D sets a wall cell to
	// u = cross(centre-p, omega), which at the contact patch (p = centre-r*z) is -omega_y*r in x: omega_y must be negative.
	// With +1 the tyres spun backwards, the patch slid at twice road speed and the run went NaN behind the rear tyres.
	const float wheel_omega_sign = -1.0f;
	if(front_stl!="") {
		Mesh* w = read_stl(dir+front_stl, s, float3x3(1.0f), off); w->set_center(w->get_bounding_box_center());
		const float r = 0.5f*(w->pmax.z-w->pmin.z);
		lbm.voxelize_mesh_on_device(w, TYPE_S|TYPE_X, w->get_center(), float3(0.0f), float3(0.0f, wheel_omega_sign*lbm_u/r, 0.0f));
	}
	if(rear_stl!="") {
		Mesh* w = read_stl(dir+rear_stl, s, float3x3(1.0f), off); w->set_center(w->get_bounding_box_center());
		const float r = 0.5f*(w->pmax.z-w->pmin.z);
		lbm.voxelize_mesh_on_device(w, TYPE_S|TYPE_X, w->get_center(), float3(0.0f), float3(0.0f, wheel_omega_sign*lbm_u/r, 0.0f));
	}
	const uint Nx=lbm.get_Nx(), Ny=lbm.get_Ny(), Nz=lbm.get_Nz(); parallel_for(lbm.get_N(), [&](ulong n) { uint x=0u, y=0u, z=0u; lbm.coordinates(n, x, y, z);
		if(lbm.flags[n]!=(TYPE_S|TYPE_X)) lbm.u.x[n] = lbm_u; // free stream (and the moving floor below)
		if(x==0u||x==Nx-1u||y==0u||y==Ny-1u||z==Nz-1u) lbm.flags[n] = TYPE_E; // far field
		if(z==0u) lbm.flags[n] = TYPE_S; // moving ground: solid with wall velocity lbm_u
	});
	// ---------------------------------------------------------------- run ----------------------------------------------------------------
	lbm.graphics.visualization_modes = VIS_FLAG_SURFACE|VIS_FIELD;
	lbm.graphics.slice_mode = 1;
	const string csv = dir+"forces.csv";
	write_file(csv, "t_s,Fx_N,Fy_N,Fz_N,My_front_axle_Nm\n");
	lbm.run(0u, lbm_T);
	const float3 ref = float3(off.x+ref_x*s, 0.5f*(float)lbm_N.y, 1.0f); // front axle at ground level, lattice units
	const ulong sample = max((ulong)1u, lbm_T/(ulong)400u);
	const ulong frame_every = frames>0u ? max((ulong)1u, lbm_T/(ulong)frames) : lbm_T+(ulong)1u;
	while(lbm.get_t()<=lbm_T) {
		if(lbm.get_t()%sample==(ulong)0u) {
			const float3 F = lbm.object_force(TYPE_S|TYPE_X);
			const float3 M = lbm.object_torque(ref, TYPE_S|TYPE_X);
			write_line(csv, to_string(units.si_t(lbm.get_t()), 5u)+","+to_string(units.si_F(F.x), 3u)+","+to_string(units.si_F(F.y), 3u)+","+to_string(units.si_F(F.z), 3u)+","+to_string(units.si_M(M.y), 3u)+"\n");
		}
#if defined(GRAPHICS) && !defined(INTERACTIVE_GRAPHICS)
		if(lbm.get_t()%frame_every==(ulong)0u&&lbm.get_t()>(ulong)0u) {
			lbm.graphics.slice_mode = 2; lbm.graphics.slice_y = (int)(0.5f*(float)Ny); // centreline side view
			lbm.graphics.visualization_modes = VIS_FLAG_SURFACE|VIS_FIELD;
			lbm.graphics.set_camera_centered(-90.0f, 0.0f, 40.0f, 2.0f);
			lbm.graphics.write_frame(dir+"frames/side/");
			lbm.graphics.slice_mode = 3; lbm.graphics.slice_z = (int)(0.08f/dx)+1; // 80 mm above ground, top view
			lbm.graphics.set_camera_centered(-90.0f, 90.0f, 40.0f, 2.0f);
			lbm.graphics.write_frame(dir+"frames/floor/");
			lbm.graphics.slice_mode = 0; lbm.graphics.visualization_modes = VIS_FLAG_SURFACE|VIS_Q_CRITERION;
			lbm.graphics.set_camera_centered(-45.0f, 25.0f, 60.0f, 1.5f);
			lbm.graphics.write_frame(dir+"frames/wake/");
		}
#endif
		lbm.run(1u, lbm_T);
	}
	write_file(dir+"done.txt", "ok\n");
} /**/
