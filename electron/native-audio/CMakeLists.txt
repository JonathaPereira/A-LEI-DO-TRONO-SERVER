cmake_minimum_required(VERSION 3.20)
project(MNAudio LANGUAGES C CXX)
set(CMAKE_POLICY_VERSION_MINIMUM 3.5 CACHE STRING "" FORCE)
set(CMAKE_POLICY_DEFAULT_CMP0091 NEW)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")

add_executable(MN-Application-Audio main.cpp)
target_compile_features(MN-Application-Audio PRIVATE cxx_std_17)
target_compile_definitions(MN-Application-Audio PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)
target_link_libraries(MN-Application-Audio PRIVATE mmdevapi ole32 avrt version user32)

add_executable(MN-Remote-Input remote-input.cpp)
target_compile_features(MN-Remote-Input PRIVATE cxx_std_17)
target_compile_definitions(MN-Remote-Input PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)
add_library(MN-ViGEmClient STATIC vendor/ViGEmClient/src/ViGEmClient.cpp)
target_include_directories(MN-ViGEmClient PUBLIC vendor/ViGEmClient/include)
target_compile_definitions(MN-ViGEmClient PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)
target_link_libraries(MN-Remote-Input PRIVATE user32 setupapi xinput MN-ViGEmClient)

include(FetchContent)
list(PREPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/../native-screen/cmake")
include_directories("${CMAKE_CURRENT_SOURCE_DIR}/../native-screen/cmake")
add_compile_definitions(MBEDTLS_USER_CONFIG_FILE=<mbedtls_user_config.h>)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(ENABLE_TESTING OFF CACHE BOOL "" FORCE)
set(ENABLE_PROGRAMS OFF CACHE BOOL "" FORCE)
FetchContent_Declare(
  mbedtls
  GIT_REPOSITORY https://github.com/Mbed-TLS/mbedtls.git
  GIT_TAG v3.6.2
  GIT_SHALLOW TRUE
)
FetchContent_MakeAvailable(mbedtls)

set(USE_MBEDTLS ON CACHE BOOL "" FORCE)
set(NO_WEBSOCKET ON CACHE BOOL "" FORCE)
set(NO_EXAMPLES ON CACHE BOOL "" FORCE)
set(NO_TESTS ON CACHE BOOL "" FORCE)
set(NO_MEDIA OFF CACHE BOOL "" FORCE)
FetchContent_Declare(
  libdatachannel
  GIT_REPOSITORY https://github.com/paullouisageneau/libdatachannel.git
  GIT_TAG v0.22.4
  GIT_SHALLOW TRUE
)
FetchContent_MakeAvailable(libdatachannel)

add_executable(MN-Screen-Publisher ../native-screen/main.cpp)
target_compile_features(MN-Screen-Publisher PRIVATE cxx_std_20)
target_compile_definitions(MN-Screen-Publisher PRIVATE UNICODE _UNICODE WIN32_LEAN_AND_MEAN NOMINMAX)
target_link_libraries(
  MN-Screen-Publisher
  PRIVATE
    LibDataChannel::LibDataChannelStatic
    d3d11
    dxgi
    mfplat
    mfuuid
    mf
    strmiids
    ole32
    oleaut32
    windowsapp
    user32
    avrt
    ws2_32
    iphlpapi
    bcrypt
)
