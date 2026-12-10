cmake_minimum_required(VERSION 3.10)

project(NAM_WASM)

# This repo builds only the wasm engine (wasm/) against the NeuralAmpModelerCore
# submodule (core/). For native tools, tests, and benchmarks, build the
# submodule directly with its own CMakeLists.
if (NOT DEFINED EMSCRIPTEN AND NOT CMAKE_SYSTEM_NAME STREQUAL "Emscripten")
	message(FATAL_ERROR "This project only supports Emscripten builds; use ./wasm/build.bash (emcmake).")
endif()

if (NOT EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/core/NAM/dsp.h"
		OR NOT EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/nam-a2-engine/engines/simd/a2lite/nam_a2lite.c")
	message(FATAL_ERROR "A submodule is missing; run: git submodule update --init --recursive")
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED OFF)
set(CMAKE_CXX_EXTENSIONS OFF)

set(NAM_DEPS_PATH "${CMAKE_CURRENT_SOURCE_DIR}/core/Dependencies")

# NAM core's A2 path: models whose config matches the A2 shape are built by
# the A2 implementation registered with core (the nam-a2-engine simd engine;
# see wasm/) instead of the generic WaveNet.
add_compile_definitions(NAM_ENABLE_A2_FAST)

add_subdirectory(wasm)
