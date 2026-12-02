# Bridge FetchContent MbedTLS targets for libdatachannel and libsrtp.
if(TARGET mbedtls AND TARGET mbedcrypto AND TARGET mbedx509)
  set(_mbedtls_inc "${mbedtls_SOURCE_DIR}/include")
  if(NOT TARGET MbedTLS::mbedtls)
    add_library(MbedTLS::mbedtls ALIAS mbedtls)
  endif()
  if(NOT TARGET MbedTLS::mbedcrypto)
    add_library(MbedTLS::mbedcrypto ALIAS mbedcrypto)
  endif()
  if(NOT TARGET MbedTLS::mbedx509)
    add_library(MbedTLS::mbedx509 ALIAS mbedx509)
  endif()
  if(NOT TARGET MbedTLS::MbedTLS)
    add_library(MbedTLS::MbedTLS INTERFACE IMPORTED)
    set_target_properties(
      MbedTLS::MbedTLS
      PROPERTIES
        INTERFACE_LINK_LIBRARIES "mbedtls;mbedx509;mbedcrypto"
        INTERFACE_INCLUDE_DIRECTORIES "${_mbedtls_inc}"
    )
  endif()
  set(MbedTLS_FOUND TRUE)
  set(MBEDTLS_FOUND TRUE)
  set(MbedTLS_INCLUDE_DIR "${_mbedtls_inc}")
  set(MbedTLS_INCLUDE_DIRS "${_mbedtls_inc}")
  set(MBEDTLS_INCLUDE_DIR "${_mbedtls_inc}")
  set(MBEDTLS_INCLUDE_DIRS "${_mbedtls_inc}")
  set(MbedTLS_LIBRARIES MbedTLS::MbedTLS)
  set(MBEDTLS_LIBRARIES MbedTLS::MbedTLS)
endif()
