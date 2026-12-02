# Bridge FetchContent MbedTLS targets for libdatachannel's find_package(MbedTLS).
if(TARGET mbedtls AND TARGET mbedcrypto AND TARGET mbedx509)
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
      PROPERTIES INTERFACE_LINK_LIBRARIES "mbedtls;mbedx509;mbedcrypto"
    )
  endif()
  set(MbedTLS_FOUND TRUE)
  set(MBEDTLS_FOUND TRUE)
  set(MbedTLS_LIBRARIES MbedTLS::MbedTLS)
endif()
