cmake_minimum_required(VERSION 3.16)
project(TheRealJugglePhysics LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(EMSCRIPTEN)
    add_executable(physics physics.cpp)
    set_target_properties(physics PROPERTIES
        SUFFIX ".js"
        RUNTIME_OUTPUT_DIRECTORY "${CMAKE_SOURCE_DIR}/public/assets"
    )
    target_compile_options(physics PRIVATE -O3 -ffast-math)
    target_link_options(physics PRIVATE
        "-sWASM=1"
        "-sMODULARIZE=1"
        "-sEXPORT_ES6=1"
        "-sEXPORTED_FUNCTIONS=['_rj_init_physics','_rj_reset_ball','_rj_set_player_pose','_rj_set_limb_collider','_rj_apply_kick_impulse','_rj_step_physics','_rj_get_state_ptr','_rj_get_touches','_rj_is_game_over','_rj_get_last_contact_zone']"
        "-sALLOW_MEMORY_GROWTH=0"
        "-sSTANDALONE_WASM=1"
        "--no-entry"
    )
else()
    add_library(real_juggle_physics STATIC physics.cpp physics.h)
    target_compile_options(real_juggle_physics PRIVATE -O3 -Wall -Wextra)
endif()
